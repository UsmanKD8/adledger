"""Login / logout using a signed Flask session cookie."""
from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from db import execute, query
from utils.auth import current_user, login_required
from utils.rate_limit import forget, too_many

MIN_PASSWORD_LENGTH = 8

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@bp.post("/login")
def login():
    if too_many("login", limit=10, window_seconds=15 * 60):
        return jsonify(error="Too many sign-in attempts. Try again in 15 minutes."), 429
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not email or not password:
        return jsonify(error="Email and password are required"), 400

    user = query("SELECT * FROM agency_user WHERE email = %s", (email,), one=True)
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify(error="Invalid email or password"), 401

    forget("login")
    session.clear()
    session["user"] = {k: user[k] for k in ("user_id", "full_name", "email", "role")}
    return jsonify(user=session["user"])


@bp.post("/signup")
def signup():
    """
    Creates a new staff account and logs it in. New accounts always get the
    Sales role; only an Admin can give someone a higher role (Agency Users page).
    """
    if too_many("signup", limit=5, window_seconds=60 * 60):
        return jsonify(error="Too many new accounts from this network. Try again later."), 429
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not full_name or not email or not password:
        return jsonify(error="Name, email and password are required"), 400
    if "@" not in email or len(email) > 120 or len(full_name) > 100:
        return jsonify(error="Enter a valid name and email"), 400
    if len(password) < MIN_PASSWORD_LENGTH:
        return jsonify(error=f"Password must be at least {MIN_PASSWORD_LENGTH} characters"), 400
    if query("SELECT user_id FROM agency_user WHERE email = %s", (email,), one=True):
        return jsonify(error="An account with this email already exists"), 400

    user_id = execute(
        "INSERT INTO agency_user (full_name, email, password_hash, role) VALUES (%s, %s, %s, 'Sales')",
        (full_name, email, generate_password_hash(password)),
    )
    session.clear()
    session["user"] = {"user_id": user_id, "full_name": full_name, "email": email, "role": "Sales"}
    return jsonify(user=session["user"]), 201


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@bp.get("/me")
@login_required
def me():
    return jsonify(user=current_user())
