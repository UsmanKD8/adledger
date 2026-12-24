"""Session-based login and role checks for API routes."""
import hashlib
import hmac
from functools import wraps

from flask import current_app, g, jsonify, session

from db import query

STAFF = ("Admin", "Manager", "Sales")
TECHNICAL = ("Developer", "Admin")

# One role for each main task of a social media marketing agency. A role reads and
# writes only the records of its task; deleting stays with Admin and Manager.
# The same list is in frontend/assets/js/layout.js.
TEAM = {
    "Strategist": {"read": {"clients", "campaigns", "deliverables", "users"}, "write": {"campaigns", "deliverables"}},
    "Content Creator": {"read": {"campaigns", "deliverables", "users"}, "write": {"deliverables"}},
    "Ads Specialist": {"read": {"campaigns", "ad_spend"}, "write": {"ad_spend"}},
    "Community Manager": {"read": {"campaigns", "leads", "followups", "users"}, "write": {"leads", "followups"}},
    "Analyst": {"read": {"campaigns", "ad_spend", "leads", "sales"}, "write": set()},
}
REPORT_READERS = (*STAFF, "Strategist", "Ads Specialist", "Analyst")
CLIENT_REPORT_READERS = (*STAFF, "Strategist", "Analyst")  # this one shows unpaid balances
# Who gets the email and phone of a lead: only the people who contact the leads.
LEAD_CALLERS = ("Manager", "Sales", "Community Manager")


def password_mark(password_hash):
    """Ties a session to the current password: after a password change, older sessions stop working."""
    key = str(current_app.config["SECRET_KEY"]).encode()
    return hmac.new(key, password_hash.encode(), hashlib.sha256).hexdigest()[:32]


def current_user():
    """
    The logged-in user, read from the database once per request. A changed role
    or a deleted account therefore takes effect immediately, not at next login.
    """
    if "user" not in g:
        user_id = session.get("user_id")
        user = user_id and query(
            "SELECT user_id, full_name, email, role, client_id, password_hash FROM agency_user "
            "WHERE user_id = %s AND status = 'Active'",
            (user_id,), one=True)
        if user and not hmac.compare_digest(password_mark(user.pop("password_hash")), str(session.get("mark"))):
            user = None
        g.user = user
    return g.user


def has_role(*roles):
    user = current_user()
    return bool(user) and user["role"] in roles


def roles_required(*roles):
    """Login required; if roles are given, only those roles may continue."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if not current_user():
                return jsonify(error="Please log in"), 401
            if roles and not has_role(*roles):
                return jsonify(error="Your account cannot open this"), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator
