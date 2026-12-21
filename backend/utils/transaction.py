"""
Runs a group of SQL statements as ONE database transaction and records every
step, so the Transaction Monitor can show what happened and where.

    with Transaction("Record payment") as t:
        t.run("LOCK",   "invoice", "SELECT ... FOR UPDATE", (5,), "Lock INV-0005")
        t.run("INSERT", "payment", "INSERT ...", (...), "Rs 500 for INV-0005")

The block ends with COMMIT. Any exception causes ROLLBACK and is passed on.
The log is written afterwards in a transaction of its own; otherwise a
ROLLBACK would erase the record of the failure as well.
"""
import time
from datetime import datetime, timezone

import pymysql
from flask import abort, current_app, g
from werkzeug.exceptions import HTTPException

from db import get_db
from utils.errors import friendly_message

KEEP = 500  # older transactions are removed from the log, so it cannot fill a small database
CHANGES = ("INSERT", "UPDATE", "DELETE", "TRIGGER")


def check_unchanged(old, before):
    """
    Stops an edit if another user saved this record after the form was opened;
    otherwise the second save would silently undo the first. "before" holds the
    values the form started with. The row is locked, so it cannot change now.
    """
    if not isinstance(before, dict):
        return
    now = current_app.json.loads(current_app.json.dumps(old))
    if any(c in now and now[c] != v for c, v in before.items()):
        abort(409, description="Another user changed this record while you were editing. "
                               "Close the form to see the new values, then edit again")


class Transaction:
    def __init__(self, name, user_id=None):
        self.name = name
        self.user_id = user_id or (g.get("user") or {}).get("user_id")
        self.steps = []
        self.savepoints = {}
        self.cancel_reason = None
        self.txn_id = None

    def __enter__(self):
        self.db = get_db()
        self.cur = self.db.cursor()
        self.started_at = datetime.now(timezone.utc).replace(tzinfo=None)
        self.clock = time.perf_counter()
        self.run("BEGIN", None, "START TRANSACTION", detail="Start: nothing is permanent until COMMIT")
        return self

    def add_step(self, action, table, detail, sql=None, result="OK"):
        self.steps.append({"action": action, "table": table, "detail": detail[:255],
                           "sql": " ".join(sql.split()) if sql else None, "result": result})

    def run(self, action, table, sql, params=None, detail=""):
        """Executes one statement; returns the cursor."""
        try:
            self.cur.execute(sql, params)
        except pymysql.MySQLError as e:
            self.add_step(action, table, f"{detail}: {friendly_message(e)}", sql, "FAILED")
            raise
        self.add_step(action, table, detail, sql)
        return self.cur

    def note_trigger(self, trigger, table, detail):
        """Records a change that a database trigger made by itself."""
        self.add_step("TRIGGER", table, f"{trigger}: {detail}")

    def savepoint(self, name):
        self.run("SAVEPOINT", None, f"SAVEPOINT {name}", detail=f"Mark a point to return to: {name}")
        self.savepoints[name] = len(self.steps)

    def rollback_to(self, name):
        self.cur.execute(f"ROLLBACK TO SAVEPOINT {name}")
        self._undo(self.savepoints[name])
        self.add_step("ROLLBACK TO", None, f"Undo only the steps after {name}", f"ROLLBACK TO SAVEPOINT {name}")

    def cancel(self, reason):
        """Ends the block with ROLLBACK instead of COMMIT, without an error."""
        self.cancel_reason = reason

    def _undo(self, from_step):
        for step in self.steps[from_step:]:
            if step["result"] == "OK" and step["action"] in CHANGES:
                step["result"] = "UNDONE"

    def __exit__(self, exc_type, exc, tb):
        reason = self._describe(exc) if exc is not None else self.cancel_reason
        if reason is not None:
            self._finish_rollback(reason)
            return False
        try:
            self.db.commit()
        except pymysql.MySQLError as e:
            self._finish_rollback(friendly_message(e))
            raise
        self.add_step("COMMIT", None, "All steps saved permanently", "COMMIT")
        self._write_log("COMMITTED", None)
        return False

    def _finish_rollback(self, reason):
        try:
            self.db.rollback()
        except pymysql.MySQLError:
            return  # connection lost: MySQL rolls back by itself, and nothing can be logged
        self._undo(0)
        self.add_step("ROLLBACK", None, "Every change was undone", "ROLLBACK")
        self._write_log("ROLLED BACK", reason)

    @staticmethod
    def _describe(exc):
        if isinstance(exc, pymysql.MySQLError):
            return friendly_message(exc)
        if isinstance(exc, HTTPException):
            return exc.description
        return "Unexpected error"

    def _write_log(self, status, error):
        duration = round((time.perf_counter() - self.clock) * 1000, 1)
        try:
            self.cur.execute(
                "INSERT INTO transaction_log (txn_name, user_id, status, started_at, duration_ms, error_message) "
                "VALUES (%s, %s, %s, %s, %s, %s)",
                (self.name[:120], self.user_id, status, self.started_at, duration, error and error[:255]))
            self.txn_id = self.cur.lastrowid
            self.cur.executemany(
                "INSERT INTO transaction_step (txn_id, step_no, action, table_name, detail, sql_text, result) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s)",
                [(self.txn_id, n, s["action"], s["table"], s["detail"], s["sql"], s["result"])
                 for n, s in enumerate(self.steps, 1)])
            self.cur.execute("DELETE FROM transaction_log WHERE txn_id <= %s", (self.txn_id - KEEP,))
            self.db.commit()
        except pymysql.MySQLError:
            # The user's own change is already decided; a logging problem must not fail it.
            self.db.rollback()
            current_app.logger.exception("Could not write the transaction log")
