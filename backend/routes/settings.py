"""
Website Editor: a Developer changes the colours, theme, texts and menu of the
website and of each portal. Everyone may read the settings, because every page
needs them. An area without rows shows the original design.
"""
import re

import pymysql
from flask import Blueprint, abort, current_app, jsonify, request

from db import query
from utils.auth import current_user, roles_required
from utils.transaction import Transaction

bp = Blueprint("settings", __name__, url_prefix="/api/settings")

AREAS = ("website", "admin", "customer", "dev")
COLOUR = r"#[0-9a-f]{6}"
# name: the values it may have. Anything else is refused, so no code can be stored.
RULES = {
    "main": COLOUR, "bg": COLOUR, "bg2": COLOUR,
    "theme": "light|dark", "corners": "square|round", "size": "small|large",
    "app_name": r".{1,30}", "notice": r".{1,200}", "headline": r".{1,80}", "intro": r".{1,300}",
}
MENU = re.compile(r"(label|hide):[a-z-]{2,30}")
HOME_PAGES = ("dashboard", "team-dashboard", "customer-dashboard", "dev-dashboard", "site-editor", "users")


def check(name, value):
    if MENU.fullmatch(name):
        kind, page = name.split(":")
        if kind == "hide" and page in HOME_PAGES:
            abort(400, description="This page cannot be hidden")
        ok = value == "1" if kind == "hide" else len(value) <= 30
    else:
        ok = name in RULES and re.fullmatch(RULES[name], value)
    if not ok:
        abort(400, description=f"This value cannot be used for {name}"[:120])


@bp.get("")
def read():
    try:
        rows = query("SELECT area, name, value FROM site_setting")
    except pymysql.MySQLError:
        current_app.logger.warning("Settings not available, showing the original design")
        return jsonify(settings=None)
    settings = {area: {} for area in AREAS}
    for row in rows:
        settings[row["area"]][row["name"]] = row["value"]
    return jsonify(settings=settings)


@bp.put("/<area>")
@roles_required("Developer")
def save(area):
    """Saves all settings of one area. A name that is missing or empty goes back to the original."""
    if area not in AREAS:
        abort(404, description="Unknown part of the website")
    data = request.get_json(silent=True) or {}
    new = {name: str(value).strip() for name, value in data.items() if value not in (None, "") and str(value).strip()}
    if len(new) > 80:
        abort(400, description="Too many settings")
    for name, value in new.items():
        check(name, value)
    with Transaction(f"Edit website settings: {area}") as t:
        old = {r["name"]: r["value"] for r in t.run(
            "LOCK", "site_setting", "SELECT name, value FROM site_setting WHERE area = %s FOR UPDATE",
            (area,), f"Lock the settings of {area}").fetchall()}
        for name in sorted(set(old) - set(new)):
            t.run("DELETE", "site_setting", "DELETE FROM site_setting WHERE area = %s AND name = %s",
                  (area, name), f"{name} back to the original")
        for name, value in new.items():
            if old.get(name) != value:
                t.run("INSERT" if name not in old else "UPDATE", "site_setting",
                      "INSERT INTO site_setting (area, name, value, updated_by) VALUES (%s, %s, %s, %s) AS n "
                      "ON DUPLICATE KEY UPDATE value = n.value, updated_by = n.updated_by",
                      (area, name, value, current_user()["user_id"]), f"{name} = {value}")
    return read()
