"""Login / logout using a signed Flask session cookie."""
from flask import Blueprint, abort, g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from db import query
from utils.auth import current_user, roles_required
from utils.rate_limit import forget, too_many
from utils.transaction import Transaction

MIN_PASSWORD_LENGTH = 8

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def log_in(user_id):
    session.clear()
    session["user_id"] = user_id
    g.pop("user", None)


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
    log_in(user["user_id"])
    return jsonify(user=current_user())


@bp.post("/signup")
def signup():
    """
    Creates a customer account together with its company and logs it in. Both
    rows are saved in one transaction: no company without an account, and no
    account without a company. Staff accounts can only be created by an Admin.
    """
    if too_many("signup", limit=5, window_seconds=60 * 60):
        return jsonify(error="Too many new accounts from this network. Try again later."), 429
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    company = (data.get("company_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not full_name or not company or not email or not password:
        return jsonify(error="Name, company, email and password are required"), 400
    if "@" not in email or len(email) > 120 or len(full_name) > 100 or len(company) > 120:
        return jsonify(error="Enter a valid name, company and email"), 400
    if len(password) < MIN_PASSWORD_LENGTH:
        return jsonify(error=f"Password must be at least {MIN_PASSWORD_LENGTH} characters"), 400

    password_hash = generate_password_hash(password)
    with Transaction("Customer sign-up") as t:
        # An existing company is never joined automatically: that would show its
        # invoices to anyone who knows its name. An Admin links such accounts.
        if t.run("CHECK", "client", "SELECT client_id FROM client WHERE company_name = %s",
                 (company,), "Is the company already registered?").fetchone():
            abort(400, description="This company is already registered. Ask the agency to add your account.")
        if t.run("CHECK", "agency_user", "SELECT user_id FROM agency_user WHERE email = %s",
                 (email,), "Is the email already used?").fetchone():
            abort(400, description="An account with this email already exists")
        client_id = t.run(
            "INSERT", "client", "INSERT INTO client (company_name, contact_person, email) VALUES (%s, %s, %s)",
            (company, full_name, email), "New company").lastrowid
        user_id = t.run(
            "INSERT", "agency_user",
            "INSERT INTO agency_user (full_name, email, password_hash, role, client_id) "
            "VALUES (%s, %s, %s, 'Customer', %s)",
            (full_name, email, password_hash, client_id), "New customer account for that company").lastrowid
        t.user_id = user_id
    log_in(user_id)
    return jsonify(user=current_user()), 201


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@bp.get("/me")
@roles_required()
def me():
    return jsonify(user=current_user())
