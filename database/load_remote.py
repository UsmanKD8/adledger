"""
Loads the AdLedger tables, triggers, views and sample data into a hosted MySQL.

1. Put the connection link of the new, empty database in database/.remote.env
   (this file is in .gitignore, never commit it):
       DATABASE_URL=mysql://user:password@host:port/database
2. Run:  backend/venv/Scripts/python.exe database/load_remote.py

On Windows, connect-database.bat does both: copy the link, then double-click it.

Hosts give you one ready-made database, often without the right to create
another, so the CREATE DATABASE / USE lines of the scripts are skipped.
It refuses to touch a database that already has tables. After a load that
stopped half-way, `--reset` first removes AdLedger's own tables and views.
"""
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "backend"))

import pymysql  # noqa: E402
from dotenv import dotenv_values  # noqa: E402

SCRIPTS = ["01_schema.sql", "02_triggers.sql", "03_views.sql", "04_seed.sql", "07_indexes.sql"]
SKIP = ("DROP DATABASE", "CREATE DATABASE", "USE ")


def split_statements(sql):
    """Split a MySQL script into statements, honouring DELIMITER changes."""
    delimiter, buf, out = ";", [], []
    for line in sql.splitlines():
        stripped = line.strip()
        if stripped.upper().startswith("DELIMITER "):
            delimiter = stripped.split()[1]
            continue
        if not buf and (not stripped or stripped.startswith("--")):
            continue
        buf.append(line)
        if stripped.endswith(delimiter):
            stmt = "\n".join(buf).rstrip()[: -len(delimiter)].strip()
            if stmt:
                out.append(stmt)
            buf = []
    return out


def own_objects():
    """Names of the tables and views that AdLedger's scripts create."""
    tables, views = [], []
    for name in SCRIPTS:
        for stmt in split_statements((HERE / name).read_text(encoding="utf8")):
            head = stmt.split("(")[0].split()
            if head[:2] == ["CREATE", "TABLE"]:
                tables.append(head[2].strip("`"))
            if "VIEW" in head[:4] and head[0] == "CREATE":
                views.append(head[head.index("VIEW") + 1])
    return tables, views


def reset(cur):
    tables, views = own_objects()
    cur.execute("SET FOREIGN_KEY_CHECKS = 0")
    for view in views:
        cur.execute(f"DROP VIEW IF EXISTS `{view}`")
    for table in tables:
        cur.execute(f"DROP TABLE IF EXISTS `{table}`")
    cur.execute("SET FOREIGN_KEY_CHECKS = 1")


def check_triggers(cur):
    """The business rules are triggers, so find out before loading anything."""
    cur.execute("CREATE TABLE adledger_check (id INT)")
    try:
        cur.execute("CREATE TRIGGER adledger_check_trg BEFORE INSERT ON adledger_check FOR EACH ROW SET NEW.id = 1")
    except pymysql.MySQLError as e:
        sys.exit(f"This host does not allow triggers (error {e.args[0]}), so AdLedger cannot use it. Nothing was loaded.")
    finally:
        cur.execute("DROP TABLE adledger_check")


def save_copied_link():
    """Save the link that was just copied (Windows clipboard). The link is never printed."""
    link = subprocess.run(["powershell", "-NoProfile", "-Command", "Get-Clipboard"],
                          capture_output=True, text=True).stdout.strip()
    if not link.startswith("mysql://") or len(link.split()) != 1:
        sys.exit("The copied text is not a database link. Copy the Connection URI in Filess, then try again.")
    path = HERE / ".remote.env"
    lines = path.read_text(encoding="utf8").splitlines() if path.exists() else []
    lines = [line for line in lines if not line.startswith("DATABASE_URL=")]
    path.write_text("\n".join([*lines, f"DATABASE_URL={link}"]) + "\n", encoding="utf8")
    print("Link saved.")


def main():
    if "--from-clipboard" in sys.argv:
        save_copied_link()
    env = {k: v for k, v in dotenv_values(HERE / ".remote.env").items() if v}
    if not env.get("DATABASE_URL"):
        sys.exit("Put DATABASE_URL=mysql://user:password@host:port/database in database/.remote.env first")
    os.environ.update({"DATABASE_URL": env["DATABASE_URL"].strip()})

    from config import Config
    from db import connect
    try:
        db = connect({k: getattr(Config, k) for k in dir(Config) if k.startswith("DB_")})
    except pymysql.MySQLError as e:
        sys.exit(f"Could not connect (error {e.args[0]}): check the link. If the host has no TLS, add ?ssl=false to it.")
    with db.cursor() as cur:
        cur.execute("SELECT VERSION() AS version, DATABASE() AS name")
        print("Connected:", cur.fetchone()["version"])
        if "--reset" in sys.argv:
            reset(cur)
        cur.execute("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()")
        if cur.fetchone()["n"]:
            sys.exit("This database already has tables, so nothing was changed.")
        check_triggers(cur)
        for name in SCRIPTS:
            for stmt in split_statements((HERE / name).read_text(encoding="utf8")):
                if not stmt.upper().startswith(SKIP):
                    cur.execute(stmt)
            db.commit()
            print("Loaded", name)
        cur.execute("SELECT COUNT(*) AS n FROM information_schema.triggers WHERE trigger_schema = DATABASE()")
        print("Triggers:", cur.fetchone()["n"])
        cur.execute("SELECT active_clients, total_leads, total_revenue FROM vw_dashboard_summary")
        print("Check:", cur.fetchone())
    db.close()


if __name__ == "__main__":
    main()
