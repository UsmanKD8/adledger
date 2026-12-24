"""Read-only report endpoints backed by the views in database/03_views.sql."""
from flask import Blueprint, jsonify

from db import query
from utils.auth import CLIENT_REPORT_READERS, REPORT_READERS, STAFF, has_role, roles_required

bp = Blueprint("reports", __name__, url_prefix="/api/reports")

LEAD_STATUSES = ["New", "Contacted", "Converted", "Lost"]


@bp.get("/campaign-performance")
@roles_required(*REPORT_READERS)
def campaign_performance():
    return jsonify(query("SELECT * FROM vw_campaign_performance ORDER BY campaign_id"))


@bp.get("/dashboard")
@roles_required(*STAFF)
def dashboard():
    summary = query("SELECT * FROM vw_dashboard_summary", one=True)
    summary["top_campaigns"] = query(
        "SELECT * FROM vw_campaign_performance ORDER BY total_revenue DESC LIMIT 5"
    )
    counts = {r["status"]: r["count"] for r in query("SELECT * FROM vw_leads_by_status")}
    summary["leads_by_status"] = [{"status": s, "count": counts.get(s, 0)} for s in LEAD_STATUSES]
    summary["overdue_invoices"] = query(
        "SELECT * FROM vw_outstanding_invoices WHERE days_past_due > 0 ORDER BY days_past_due DESC LIMIT 5")
    if has_role("Admin"):
        summary["accounts_by_role"] = query(
            "SELECT role, COUNT(*) AS count FROM agency_user GROUP BY role ORDER BY role")
        summary["pending_accounts"] = query(
            "SELECT user_id, full_name, email, role FROM agency_user WHERE status = 'Pending' ORDER BY user_id")
        summary["recent_transactions"] = query(
            "SELECT txn_id, txn_name, user_name, status, started_at FROM vw_transaction_monitor "
            "ORDER BY txn_id DESC LIMIT 6")
        for row in summary["recent_transactions"]:
            row["started_at"] = row["started_at"].isoformat() + "Z"
    return jsonify(summary)


@bp.get("/outstanding-invoices")
@roles_required(*STAFF)
def outstanding_invoices():
    return jsonify(query("SELECT * FROM vw_outstanding_invoices ORDER BY due_date"))


@bp.get("/client-summary")
@roles_required(*CLIENT_REPORT_READERS)
def client_summary():
    return jsonify(query("SELECT * FROM vw_client_summary ORDER BY total_revenue DESC"))
