"""
Customer dashboard. Every query is limited to the client_id of the logged-in
account, which comes from the database and never from the browser.
"""
from datetime import date

from flask import Blueprint, abort, jsonify, request

from db import query
from utils.auth import current_user, roles_required
from utils.billing import record_payment
from utils.transaction import Transaction, check_unchanged

bp = Blueprint("customer", __name__, url_prefix="/api/customer")

# What customers may add for their own company. "parent" is the record it belongs
# to, which is checked against the customer's client_id.
ADDABLE = {
    "campaigns": {"label": "campaign", "table": "campaign", "parent": None,
                  "columns": ["campaign_name", "platform", "objective", "start_date", "end_date", "budget"],
                  "required": ["campaign_name", "platform", "start_date", "budget"]},
    "leads": {"label": "lead", "table": "`lead`", "parent": "campaign",
              "columns": ["campaign_id", "lead_name", "email", "phone", "source", "lead_date"],
              "required": ["campaign_id", "lead_name", "lead_date"]},
    "ad_spend": {"label": "ad spend", "table": "ad_spend", "parent": "campaign",
                 "columns": ["campaign_id", "spend_date", "amount", "impressions", "clicks"],
                 "required": ["campaign_id", "spend_date", "amount"]},
    "sales": {"label": "sale", "table": "sale", "parent": "lead",
              "columns": ["lead_id", "sale_date", "sale_amount", "product_service"],
              "required": ["lead_id", "sale_date", "sale_amount"]},
    "deliverables": {"label": "task", "table": "deliverable", "parent": "campaign",
                     "columns": ["campaign_id", "title", "due_date"],
                     "required": ["campaign_id", "title"]},
}
# Each query returns the record only if it belongs to the client.
OWNED = {
    "campaign": "SELECT * FROM campaign WHERE campaign_id = %s AND client_id = %s FOR UPDATE",
    "lead": "SELECT l.* FROM `lead` l JOIN campaign c ON c.campaign_id = l.campaign_id "
            "WHERE l.lead_id = %s AND c.client_id = %s FOR UPDATE",
    "deliverable": "SELECT d.* FROM deliverable d JOIN campaign c ON c.campaign_id = d.campaign_id "
                   "WHERE d.deliverable_id = %s AND c.client_id = %s FOR UPDATE",
}

# What customers may change later. A sale is what converts a lead, so nobody sets "Converted" by hand.
EDITABLE = {
    "campaigns": {"table": "campaign", "pk": "campaign_id",
                  "columns": ["campaign_name", "platform", "objective", "start_date", "end_date", "budget", "status"]},
    "leads": {"table": "lead", "pk": "lead_id",
              "columns": ["lead_name", "email", "phone", "source", "lead_date", "status"]},
}


def lock_own(t, table, row_id):
    """Locks a record, and stops if it is not from the customer's own company."""
    row = t.run("LOCK", table, OWNED[table], (row_id, current_user()["client_id"]),
                f"Lock the {table}, only if it belongs to this customer").fetchone()
    if row is None:
        abort(400, description=f"{table.capitalize()} not found")
    return row


@bp.get("/dashboard")
@roles_required("Customer")
def dashboard():
    client = (current_user()["client_id"],)
    return jsonify(
        company=query("SELECT company_name, contact_person, email, phone, industry, status "
                      "FROM client WHERE client_id = %s", client, one=True),
        summary=query("SELECT total_campaigns, total_spend, total_leads, total_revenue, outstanding "
                      "FROM vw_client_summary WHERE client_id = %s", client, one=True),
        campaigns=query("SELECT p.campaign_id, p.campaign_name, p.platform, p.status, p.budget, p.total_spend, "
                        "p.total_leads, p.total_customers, p.total_revenue, p.roas, "
                        "c.objective, c.start_date, c.end_date "
                        "FROM vw_campaign_performance p JOIN campaign c ON c.campaign_id = p.campaign_id "
                        "WHERE p.client_id = %s ORDER BY p.campaign_id DESC", client),
        invoices=query("SELECT invoice_id, issue_date, due_date, total_amount, amount_paid, balance, status "
                       "FROM vw_invoice_balance WHERE client_id = %s ORDER BY invoice_id DESC", client),
        payments=query("SELECT p.payment_id, p.invoice_id, p.payment_date, p.amount, p.payment_method "
                       "FROM payment p JOIN invoice i ON i.invoice_id = p.invoice_id "
                       "WHERE i.client_id = %s ORDER BY p.payment_id DESC", client),
        deliverables=query("SELECT d.deliverable_id, d.title, d.due_date, d.status, c.campaign_name "
                           "FROM deliverable d JOIN campaign c ON c.campaign_id = d.campaign_id "
                           "WHERE c.client_id = %s ORDER BY d.due_date", client),
        leads=query("SELECT l.lead_id, l.lead_name, l.email, l.phone, l.source, l.lead_date, l.status, "
                    "c.campaign_name FROM `lead` l JOIN campaign c ON c.campaign_id = l.campaign_id "
                    "WHERE c.client_id = %s ORDER BY l.lead_id DESC", client),
    )

@bp.post("/payments")
@roles_required("Customer")
def pay():
    """Demo payment: records the payment in the database; no real money moves."""
    data = request.get_json(silent=True) or {}
    if not data.get("invoice_id") or not data.get("amount"):
        abort(400, description="Choose an invoice and an amount")
    payment_id, status = record_payment(
        data["invoice_id"], date.today(), data["amount"], data.get("payment_method"),
        client_id=current_user()["client_id"], name="Customer pays invoice")
    return jsonify(payment_id=payment_id, invoice_status=status), 201


@bp.post("/<kind>")
@roles_required("Customer")
def add(kind):
    """Customers run their own campaigns: they add records for their own company only."""
    spec = ADDABLE.get(kind) or abort(404, description="Unknown record type")
    raw = request.get_json(silent=True) or {}
    data = {c: raw[c] for c in spec["columns"] if raw.get(c) not in (None, "")}
    missing = [c.replace("_id", "").replace("_", " ") for c in spec["required"] if c not in data]
    if missing:
        abort(400, description=f"Fill in: {', '.join(missing)}")

    with Transaction(f"Customer adds {spec['label']}") as t:
        parent = lock_own(t, spec["parent"], data[spec["parent"] + "_id"]) if spec["parent"] else None
        if kind == "campaigns":
            data["client_id"] = current_user()["client_id"]
        if kind == "deliverables":
            data["user_id"] = current_user()["user_id"]
        new_id = t.run(
            "INSERT", spec["table"].strip("`"),
            f"INSERT INTO {spec['table']} ({', '.join(data)}) VALUES ({', '.join(['%s'] * len(data))})",
            tuple(data.values()), f"New {spec['label']}").lastrowid
        if kind == "sales" and parent["status"] != "Converted":
            t.note_trigger("trg_sale_converts_lead", "lead", f"lead status {parent['status']} → Converted")
            t.note_trigger("trg_lead_status_log", "lead_status_log", "status change written to the history")
    return jsonify(id=new_id), 201


@bp.post("/deliverables/<int:task_id>/done")
@roles_required("Customer")
def finish_task(task_id):
    with Transaction("Customer finishes task") as t:
        lock_own(t, "deliverable", task_id)
        t.run("UPDATE", "deliverable", "UPDATE deliverable SET status = 'Done' WHERE deliverable_id = %s",
              (task_id,), "Task is done")
    return jsonify(ok=True)


@bp.put("/<kind>/<int:row_id>")
@roles_required("Customer")
def edit(kind, row_id):
    spec = EDITABLE.get(kind) or abort(404, description="Unknown record type")
    raw = request.get_json(silent=True) or {}
    data = {c: (raw[c] if raw[c] != "" else None) for c in spec["columns"] if c in raw}
    if not data:
        abort(400, description="No data sent")
    table = spec["table"]
    with Transaction(f"Customer edits {table}") as t:
        old = lock_own(t, table, row_id)
        check_unchanged(old, raw.get("_before"))
        status = data.get("status", old["status"])
        if kind == "leads" and status != old["status"] and "Converted" in (status, old["status"]):
            abort(400, description="A lead becomes Converted only when a sale is recorded, and then stays Converted")
        t.run("UPDATE", table, f"UPDATE `{table}` SET {', '.join(f'{c} = %s' for c in data)} WHERE {spec['pk']} = %s",
              (*data.values(), row_id), f"Change {table} #{row_id}")
        if kind == "leads" and status != old["status"]:
            t.note_trigger("trg_lead_status_log", "lead_status_log", f"{old['status']} → {status} written to the history")
    return jsonify(ok=True)


@bp.put("/company")
@roles_required("Customer")
def edit_company():
    """Contact details only. The company name is on invoices, so the agency changes that."""
    raw = request.get_json(silent=True) or {}
    if not raw.get("email"):
        abort(400, description="Enter the company's email")
    with Transaction("Customer edits company") as t:
        t.run("UPDATE", "client",
              "UPDATE client SET contact_person = %s, email = %s, phone = %s, industry = %s WHERE client_id = %s",
              (raw.get("contact_person") or None, raw["email"], raw.get("phone") or None,
               raw.get("industry") or None, current_user()["client_id"]), "Change own contact details")
    return jsonify(ok=True)
