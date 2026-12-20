"""Transaction Monitor and developer dashboard (Developer and Admin only)."""
import time
from datetime import date, timedelta

import pymysql
from flask import Blueprint, abort, current_app, jsonify

from db import get_db, query
from utils.auth import TECHNICAL, roles_required
from utils.billing import insert_payment, invoice_no
from utils.transaction import Transaction

bp = Blueprint("transactions", __name__, url_prefix="/api")

DEMOS = {
    "commit": "Demo: COMMIT",
    "rollback": "Demo: ROLLBACK",
    "savepoint": "Demo: SAVEPOINT",
    "error": "Demo: error → automatic ROLLBACK",
}


@bp.get("/transactions")
@roles_required(*TECHNICAL)
def list_transactions():
    """The newest 40 transactions with all their steps, plus totals."""
    items = query("SELECT * FROM vw_transaction_monitor ORDER BY txn_id DESC LIMIT 40")
    by_id = {t["txn_id"]: t for t in items}
    for t in items:
        t["started_at"] = t["started_at"].isoformat() + "Z"
        t["steps"] = []
    if by_id:
        marks = ", ".join(["%s"] * len(by_id))
        for s in query(f"SELECT * FROM transaction_step WHERE txn_id IN ({marks}) ORDER BY txn_id, step_no",
                       tuple(by_id)):
            by_id[s.pop("txn_id")]["steps"].append(s)
    summary = query(
        "SELECT COUNT(*) AS total, COALESCE(SUM(status = 'COMMITTED'), 0) AS committed, "
        "COALESCE(SUM(status = 'ROLLED BACK'), 0) AS rolled_back, "
        "COALESCE(ROUND(AVG(duration_ms), 1), 0) AS avg_ms FROM transaction_log", one=True)
    return jsonify(summary=summary, items=items)


@bp.get("/dev/overview")
@roles_required(*TECHNICAL)
def overview():
    start = time.perf_counter()
    server = query("SELECT VERSION() AS version, DATABASE() AS db_name, @@transaction_isolation AS isolation", one=True)
    ping_ms = round((time.perf_counter() - start) * 1000, 1)
    objects = query("CALL sp_db_objects()")
    tables = [o["object_name"] for o in objects if o["object_type"] == "Table"]
    counts = query(" UNION ALL ".join(f"SELECT '{t}' AS table_name, COUNT(*) AS row_count FROM `{t}`" for t in tables))
    routes = sorted((r.rule, m) for r in current_app.url_map.iter_rules() if r.rule.startswith("/api/")
                    for m in r.methods - {"HEAD", "OPTIONS"})
    return jsonify(server={**server, "ping_ms": ping_ms}, tables=counts,
                   objects=[o for o in objects if o["object_type"] != "Table"],
                   routes=[{"method": m, "path": path} for path, m in routes])


# --------------------------------------------------------------------- demos

def counts():
    row = query("SELECT (SELECT COUNT(*) FROM invoice) AS invoices, (SELECT COUNT(*) FROM payment) AS payments",
                one=True)
    get_db().commit()  # end this read, so the next count sees fresh data
    return row


def new_invoice(t):
    client_id = t.run("CHECK", "client", "SELECT MIN(client_id) AS id FROM client",
                      detail="Pick a client").fetchone()["id"]
    if client_id is None:
        abort(400, description="Add a client first")
    today = date.today()
    invoice_id = t.run(
        "INSERT", "invoice",
        "INSERT INTO invoice (client_id, issue_date, due_date, total_amount) VALUES (%s, %s, %s, %s)",
        (client_id, today, today + timedelta(days=15), 1000), "New demo invoice of Rs 1000").lastrowid
    return invoice_id, today


def clean_up(invoice_id):
    with Transaction("Demo clean-up") as t:
        t.run("DELETE", "invoice", "DELETE FROM invoice WHERE invoice_id = %s", (invoice_id,),
              f"Remove demo {invoice_no(invoice_id)}; its payments go with it (CASCADE)")


@bp.post("/transactions/demo/<kind>")
@roles_required(*TECHNICAL)
def run_demo(kind):
    """
    Real transactions on the real tables for a live demonstration. The sample
    data is the same afterwards: committed demo rows are removed again.
    """
    if kind not in DEMOS:
        abort(404, description="Unknown demo")
    before = counts()
    t = Transaction(DEMOS[kind])
    try:
        with t:
            invoice_id, today = new_invoice(t)
            if kind == "commit":
                insert_payment(t, invoice_id, today, 400, "Cash", "Unpaid")
            elif kind == "rollback":
                insert_payment(t, invoice_id, today, 1000, "Cash", "Unpaid")
                t.cancel("Cancelled on purpose")
            elif kind == "savepoint":
                _, status = insert_payment(t, invoice_id, today, 400, "Cash", "Unpaid")
                t.savepoint("after_first_payment")
                insert_payment(t, invoice_id, today, 300, "Cash", status)
                t.rollback_to("after_first_payment")
            else:
                insert_payment(t, invoice_id, today, 5000, "Cash", "Unpaid")
    except pymysql.MySQLError as e:
        if kind != "error" or e.args[0] != 1644:  # 1644 = the trigger refused it, as intended
            raise
    after = counts()
    if kind in ("commit", "savepoint"):
        clean_up(invoice_id)
    return jsonify(txn_id=t.txn_id, before=before, after=after)
