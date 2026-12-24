"""
Maps each API resource name (used by frontend/assets/js/api.js) to its
MySQL table, primary key and the columns the API may write.
"""

RESOURCES = {
    "users": {
        "label": "user account",
        "table": "agency_user",
        "pk": "user_id",
        "columns": ["full_name", "email", "role", "client_id", "status"],
        "select": "user_id, full_name, email, role, client_id, status, created_at",  # never expose password_hash
        "write_roles": ["Admin"],
        "staff_only": ["email", "client_id", "status", "created_at"],
    },
    "clients": {
        "label": "client",
        "table": "client",
        "pk": "client_id",
        "columns": ["company_name", "contact_person", "email", "phone", "industry", "status"],
        "staff_only": ["contact_person", "email", "phone"],
    },
    "campaigns": {
        "label": "campaign",
        "table": "campaign",
        "pk": "campaign_id",
        "columns": ["client_id", "campaign_name", "platform", "objective",
                    "start_date", "end_date", "budget", "status"],
    },
    "ad_spend": {
        "label": "ad spend record",
        "table": "ad_spend",
        "pk": "spend_id",
        "columns": ["campaign_id", "spend_date", "amount", "impressions", "clicks"],
    },
    "leads": {
        "label": "lead",
        "table": "`lead`",  # LEAD is a reserved word in MySQL 8
        "pk": "lead_id",
        "columns": ["campaign_id", "lead_name", "email", "phone", "source", "lead_date", "status"],
        "private": ["email", "phone"],  # belongs to the client company, see visible() in crud.py
    },
    "followups": {
        "label": "follow-up",
        "table": "lead_followup",
        "pk": "followup_id",
        "columns": ["lead_id", "user_id", "followup_date", "method", "notes", "outcome"],
    },
    "sales": {
        "label": "sale",
        "table": "sale",
        "pk": "sale_id",
        "columns": ["lead_id", "sale_date", "sale_amount", "product_service"],
    },
    "invoices": {
        "label": "invoice",
        "table": "invoice",
        "pk": "invoice_id",
        "columns": ["client_id", "issue_date", "due_date", "total_amount"],  # status is set by triggers
        # An unpaid invoice is Overdue once its due date passes (same rule as vw_invoice_balance).
        "select": "invoice_id, client_id, issue_date, due_date, total_amount, "
                  "IF(status = 'Unpaid' AND due_date < CURDATE(), 'Overdue', status) AS status",
    },
    "payments": {
        "label": "payment",
        "table": "payment",
        "pk": "payment_id",
        "columns": ["invoice_id", "payment_date", "amount", "payment_method"],
    },
    "deliverables": {
        "label": "deliverable",
        "table": "deliverable",
        "pk": "deliverable_id",
        "columns": ["campaign_id", "user_id", "title", "due_date", "status"],
    },
}
