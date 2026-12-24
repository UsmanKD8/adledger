"""Session-based login and role checks for API routes."""
import hashlib
import hmac
from functools import wraps

from flask import current_app, g, jsonify, session

from db import query

STAFF = ("Admin", "Manager", "Sales")
TECHNICAL = ("Developer", "Admin")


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
