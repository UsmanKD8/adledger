"""
Generic REST endpoints for every table in resources.py:

    GET    /api/<resource>         list rows
    GET    /api/<resource>/<id>    one row
    POST   /api/<resource>         insert
    PUT    /api/<resource>/<id>    update
    DELETE /api/<resource>/<id>    delete (Admin / Manager only)

Only staff (Admin, Manager, Sales) and the five team roles may use them; a team
role gets only the tables of its task (utils/auth.py). Every change runs inside a
logged Transaction, see utils/transaction.py.
"""
from flask import Blueprint, abort, jsonify, request
from werkzeug.security import generate_password_hash

from db import query
from resources import RESOURCES
from utils.auth import LEAD_CALLERS, STAFF, TEAM, current_user, has_role, roles_required
from utils.billing import lock_invoice, note_status, record_payment
from utils.transaction import Transaction, check_unchanged

bp = Blueprint("crud", __name__, url_prefix="/api")


def get_resource(name, action="read"):
    res = RESOURCES.get(name)
    if res is None:
        abort(404, description=f"Unknown resource '{name}'")
    team = TEAM.get(current_user()["role"])
    if team and name not in team[action]:
        abort(403, description="Your account cannot open this" if action == "read"
              else "You do not have permission to change this data")
    return res


def check_write_access(res):
    roles = res.get("write_roles")
    if roles and not has_role(*roles):
        abort(403, description="You do not have permission to change this data")


def clean_payload(res, data):
    """Keep only known columns; empty form fields become NULL."""
    clean = {c: (data[c] if data[c] != "" else None) for c in res["columns"] if c in data}
    if res["table"] == "agency_user" and clean.get("role", "Customer") != "Customer":
        clean["client_id"] = None  # only customer accounts belong to a client
    return clean


def check_password(password):
    if not isinstance(password, str) or len(password) < 8:
        abort(400, description="Password must be at least 8 characters")


def visible(res, row):
    """
    A client's private columns (the contacts of its leads) are shown only to the
    roles that contact the leads. The team roles see just the name and role of
    other accounts, and no contact details of clients.
    """
    if not row:
        return row
    hidden = set() if has_role(*LEAD_CALLERS) else set(res.get("private", ()))
    if has_role(*TEAM):
        hidden |= set(res.get("staff_only", ()))
    return {k: v for k, v in row.items() if k not in hidden}


def lock_row(t, res, row_id):
    row = t.run("LOCK", res["table"].strip("`"),
                f"SELECT {res.get('select', '*')} FROM {res['table']} WHERE {res['pk']} = %s FOR UPDATE",
                (row_id,), f"Lock {res['label']} #{row_id}").fetchone()
    if row is None:
        abort(404, description="Record not found")
    return row


def fetch_one(res, row_id):
    select = res.get("select", "*")
    return visible(res, query(f"SELECT {select} FROM {res['table']} WHERE {res['pk']} = %s", (row_id,), one=True))


@bp.get("/<resource>")
@roles_required(*STAFF, *TEAM)
def list_rows(resource):
    res = get_resource(resource)
    select = res.get("select", "*")
    return jsonify([visible(res, r) for r in query(f"SELECT {select} FROM {res['table']} ORDER BY {res['pk']}")])


@bp.get("/<resource>/<int:row_id>")
@roles_required(*STAFF, *TEAM)
def get_row(resource, row_id):
    res = get_resource(resource)
    row = fetch_one(res, row_id)
    if row is None:
        abort(404, description="Record not found")
    return jsonify(row)


@bp.post("/<resource>")
@roles_required(*STAFF, *TEAM)
def create_row(resource):
    res = get_resource(resource, "write")
    check_write_access(res)
    raw = request.get_json(silent=True) or {}
    data = clean_payload(res, raw)

    if resource == "users":
        check_password(raw.get("password"))
        data["password_hash"] = generate_password_hash(raw["password"])
    if resource == "payments":
        payment_id, status = record_payment(data.get("invoice_id"), data.get("payment_date"),
                                            data.get("amount"), data.get("payment_method"))
        return jsonify({**fetch_one(res, payment_id), "invoice_status": status}), 201
    if not data:
        abort(400, description="No data sent")

    cols = ", ".join(data)
    marks = ", ".join(["%s"] * len(data))
    table = res["table"].strip("`")
    with Transaction(f"Add {res['label']}") as t:
        lead = None
        if resource == "sales":
            lead = t.run("LOCK", "lead", "SELECT status FROM `lead` WHERE lead_id = %s FOR UPDATE",
                         (data.get("lead_id"),), "Lock the lead that bought").fetchone()
        new_id = t.run("INSERT", table, f"INSERT INTO {res['table']} ({cols}) VALUES ({marks})",
                       tuple(data.values()), f"New {res['label']}").lastrowid
        if lead and lead["status"] != "Converted":
            t.note_trigger("trg_sale_converts_lead", "lead", f"lead status {lead['status']} → Converted")
            t.note_trigger("trg_lead_status_log", "lead_status_log", "status change written to the history")
    return jsonify(fetch_one(res, new_id)), 201


@bp.put("/<resource>/<int:row_id>")
@roles_required(*STAFF, *TEAM)
def update_row(resource, row_id):
    res = get_resource(resource, "write")
    check_write_access(res)
    raw = request.get_json(silent=True) or {}
    data = visible(res, clean_payload(res, raw))  # a hidden column cannot be overwritten
    if resource == "users" and raw.get("password"):
        check_password(raw["password"])
        data["password_hash"] = generate_password_hash(raw["password"])
    if not data:
        abort(400, description="No data sent")
    if resource == "users" and row_id == current_user()["user_id"] and data.get("role", "Admin") != "Admin":
        abort(400, description="You cannot change your own role")
    if resource == "users" and row_id == current_user()["user_id"] and data.get("status", "Active") != "Active":
        abort(400, description="You cannot deactivate your own account")

    sets = ", ".join(f"{c} = %s" for c in data)
    table = res["table"].strip("`")
    with Transaction(f"Edit {res['label']}") as t:
        old = lock_row(t, res, row_id)
        check_unchanged(visible(res, old), raw.get("_before"))
        invoices = {}
        if resource == "payments":
            for invoice_id in sorted({int(old["invoice_id"]), int(data.get("invoice_id") or old["invoice_id"])}):
                invoices[invoice_id] = lock_invoice(t, invoice_id)["status"]
        t.run("UPDATE", table, f"UPDATE {res['table']} SET {sets} WHERE {res['pk']} = %s",
              (*data.values(), row_id), f"Change {res['label']} #{row_id}")
        for invoice_id, status in invoices.items():
            note_status(t, "trg_payment_after_update", invoice_id, status)
        if resource == "invoices":
            note_status(t, "trg_invoice_before_update", row_id, old["status"])
        if resource == "leads" and data.get("status", old["status"]) != old["status"]:
            t.note_trigger("trg_lead_status_log", "lead_status_log",
                           f"{old['status']} → {data['status']} written to the history")
        if resource == "sales" and str(data.get("lead_id", old["lead_id"])) != str(old["lead_id"]):
            t.note_trigger("trg_sale_after_update", "lead",
                           f"lead #{data['lead_id']} → Converted, lead #{old['lead_id']} → Contacted")
    return jsonify(fetch_one(res, row_id))


@bp.delete("/<resource>/<int:row_id>")
@roles_required(*STAFF, *TEAM)
def delete_row(resource, row_id):
    res = get_resource(resource, "write")
    check_write_access(res)
    if not has_role("Admin", "Manager"):
        abort(403, description="Only Admin or Manager can delete records")
    if resource == "users" and row_id == current_user()["user_id"]:
        abort(400, description="You cannot delete your own account")
    table = res["table"].strip("`")
    with Transaction(f"Delete {res['label']}") as t:
        old = lock_row(t, res, row_id)
        invoice = lock_invoice(t, old["invoice_id"]) if resource == "payments" else None
        t.run("DELETE", table, f"DELETE FROM {res['table']} WHERE {res['pk']} = %s",
              (row_id,), f"Remove {res['label']} #{row_id}")
        if invoice:
            note_status(t, "trg_payment_after_delete", old["invoice_id"], invoice["status"])
        if resource == "sales":
            t.note_trigger("trg_sale_after_delete", "lead", f"lead #{old['lead_id']} → Contacted")
    return jsonify(ok=True)
