"""Payment transaction shared by the staff pages and the customer dashboard."""
from flask import abort

from utils.transaction import Transaction


def invoice_no(invoice_id):
    return f"INV-{int(invoice_id):04d}"


def lock_invoice(t, invoice_id, client_id=None):
    """Locks one invoice row so two payments cannot be checked at the same time."""
    sql = "SELECT invoice_id, status FROM invoice WHERE invoice_id = %s"
    params = [invoice_id]
    if client_id is not None:  # customers: only their own invoices
        sql += " AND client_id = %s"
        params.append(client_id)
    row = t.run("LOCK", "invoice", sql + " FOR UPDATE", params, "Lock the invoice row").fetchone()
    if row is None:
        abort(400, description="Invoice not found")
    return row


def note_status(t, trigger, invoice_id, before):
    t.cur.execute("SELECT status FROM invoice WHERE invoice_id = %s", (invoice_id,))
    after = t.cur.fetchone()["status"]
    change = f"{before} → {after}" if before != after else f"stays {after}"
    t.note_trigger(trigger, "invoice", f"{invoice_no(invoice_id)} status {change}")
    return after


def insert_payment(t, invoice_id, payment_date, amount, method, status_before):
    payment_id = t.run(
        "INSERT", "payment",
        "INSERT INTO payment (invoice_id, payment_date, amount, payment_method) VALUES (%s, %s, %s, %s)",
        (invoice_id, payment_date, amount, method or "Bank Transfer"),
        f"Payment of Rs {amount} for {invoice_no(invoice_id)}").lastrowid
    return payment_id, note_status(t, "trg_payment_after_insert", invoice_id, status_before)


def record_payment(invoice_id, payment_date, amount, method, client_id=None, name="Record payment"):
    with Transaction(name) as t:
        invoice = lock_invoice(t, invoice_id, client_id)
        return insert_payment(t, invoice["invoice_id"], payment_date, amount, method, invoice["status"])
