"""MySQL connection handling: one connection per request, closed on teardown."""
import os
import random
import tempfile
import time

import pymysql
from flask import current_app, g

# cannot connect, connection lost while connecting, too many connections (server / user)
RETRY_CODES = (2003, 2013, 1040, 1203, 1226)


def ssl_options(cfg):
    if not cfg["DB_SSL"]:
        return {}
    if cfg["DB_SSL_CA"]:
        path = os.path.join(tempfile.gettempdir(), "adledger-db-ca.pem")
        if not os.path.exists(path):
            with open(path, "w") as f:
                f.write(cfg["DB_SSL_CA"].replace("\\n", "\n"))
        return {"ssl_ca": path, "ssl_verify_cert": True}
    # TLS without certificate verification
    return {"ssl": {"check_hostname": False}}


def connect(cfg):
    """
    Opens a connection. Small hosted plans pause an idle database and allow few
    connections at a time, so a failed attempt is repeated before giving up. The
    random wait keeps many users from all trying again at the same moment.
    """
    for attempt in range(6):
        try:
            return pymysql.connect(
                host=cfg["DB_HOST"],
                port=cfg["DB_PORT"],
                user=cfg["DB_USER"],
                password=cfg["DB_PASSWORD"],
                database=cfg["DB_NAME"],
                cursorclass=pymysql.cursors.DictCursor,
                autocommit=False,
                charset="utf8mb4",
                connect_timeout=5,
                **ssl_options(cfg),
            )
        except pymysql.OperationalError as e:
            if attempt == 5 or e.args[0] not in RETRY_CODES:
                raise
            time.sleep(random.uniform(0.2, 0.8))


def get_db():
    if "db" not in g:
        g.db = connect(current_app.config)
    return g.db


def close_db(_exc=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def query(sql, params=None, one=False):
    """Run a SELECT and return a list of dict rows (or one row)."""
    with get_db().cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchone() if one else cur.fetchall()
