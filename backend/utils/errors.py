"""Turns MySQL errors into messages a user can understand."""

# MySQL error codes that mean "the data broke a rule" (shown to the user as 400).
USER_ERROR_CODES = {
    1205,  # waited too long for a row another user has locked
    1213,  # deadlock: two users changed the same rows, MySQL stopped one
    1048,  # column cannot be null
    1062,  # duplicate entry (UNIQUE)
    1406,  # text too long for the column
    1264,  # out of range value
    1265,  # data truncated (bad ENUM value)
    1292,  # incorrect date/number value
    1366,  # incorrect value for column
    1451,  # cannot delete: row is referenced by a foreign key
    1452,  # foreign key target does not exist
    1644,  # SIGNAL from a trigger
    3819,  # CHECK constraint violated
}


# What to tell the user when a CHECK constraint from 01_schema.sql is violated.
CHECK_MESSAGES = {
    "chk_campaign_budget": "Budget cannot be negative",
    "chk_campaign_dates": "End date cannot be before the start date",
    "chk_spend_amount": "Amount cannot be negative",
    "chk_spend_counts": "Clicks cannot be negative or more than impressions",
    "chk_lead_contact": "Enter at least an email or a phone number for the lead",
    "chk_sale_amount": "Sale amount must be more than 0",
    "chk_invoice_amount": "Invoice total must be more than 0",
    "chk_invoice_dates": "Due date cannot be before the issue date",
    "chk_user_customer": "A Customer account must be linked to a client",
    "chk_payment_amount": "Payment amount must be more than 0",
}


def is_user_error(error):
    """True when the data broke a rule (400), False when the database itself failed (500)."""
    return bool(error.args) and error.args[0] in USER_ERROR_CODES


def friendly_message(error):
    code = error.args[0] if error.args else None
    message = str(error.args[1]) if len(error.args) > 1 else str(error)
    if code not in USER_ERROR_CODES:
        return f"The database is not available right now (error {code})"
    if code in (1205, 1213):
        return "Another user is changing the same record. Please try again"
    if code == 1406:
        return "One of the values is too long"
    if code == 1451:
        return "This record is used by other records, so it cannot be deleted"
    if code == 1452:
        return "The selected related record does not exist"
    if code == 1062:
        if "sale.lead_id" in message:
            return "This lead already has a sale"
        if "uq_spend_campaign_day" in message:
            return "This campaign already has a spend record for that date"
        return "A record with this value already exists: " + message.split("'")[1]
    if code == 3819:
        return next((m for name, m in CHECK_MESSAGES.items() if name in message), message)
    return message
