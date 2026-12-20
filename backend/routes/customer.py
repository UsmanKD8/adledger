"""
Customer dashboard. Every query is limited to the client_id of the logged-in
account, which comes from the database and never from the browser.
"""
from datetime import date

from flask import Blueprint, abort, jsonify, request

from db import query
from utils.auth import current_user, roles_required
from utils.billing import record_payment

bp = Blueprint("customer", __name__, url_prefix="/api/customer")


@bp.get("/dashboard")
@roles_required("Customer")
def dashboard():
    client = (current_user()["client_id"],)
    return jsonify(
        company=query("SELECT company_name, contact_person, email, phone, industry, status "
                      "FROM client WHERE client_id = %s", client, one=True),
        summary=query("SELECT total_campaigns, total_spend, total_leads, total_revenue, outstanding "
                      "FROM vw_client_summary WHERE client_id = %s", client, one=True),
        campaigns=query("SELECT campaign_id, campaign_name, platform, status, budget, total_spend, total_leads, "
                        "total_customers, total_revenue, roas "
                        "FROM vw_campaign_performance WHERE client_id = %s ORDER BY campaign_id", client),
        invoices=query("SELECT invoice_id, issue_date, due_date, total_amount, amount_paid, balance, status "
                       "FROM vw_invoice_balance WHERE client_id = %s ORDER BY invoice_id DESC", client),
        payments=query("SELECT p.payment_id, p.invoice_id, p.payment_date, p.amount, p.payment_method "
                       "FROM payment p JOIN invoice i ON i.invoice_id = p.invoice_id "
                       "WHERE i.client_id = %s ORDER BY p.payment_id DESC", client),
        deliverables=query("SELECT d.deliverable_id, d.title, d.due_date, d.status, c.campaign_name "
                           "FROM deliverable d JOIN campaign c ON c.campaign_id = d.campaign_id "
                           "WHERE c.client_id = %s ORDER BY d.due_date", client),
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
