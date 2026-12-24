"""Login / logout using a signed Flask session cookie."""
import re

from flask import Blueprint, abort, g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from db import query
from utils.auth import current_user, password_mark, roles_required
from utils.rate_limit import forget, too_many
from utils.transaction import Transaction

MIN_PASSWORD_LENGTH = 8
# Checked when the email is unknown, so the answer takes equally long and does not reveal which emails exist.
NO_USER_HASH = generate_password_hash("no such user")

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def log_in(user_id, password_hash):
    session.clear()
    session.permanent = True  # ends after PERMANENT_SESSION_LIFETIME
    session["user_id"] = user_id
    session["mark"] = password_mark(password_hash)
    g.pop("user", None)


@bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email") or "").strip().lower()
    # Per account, so many people on one network (a class) can sign in together.
    attempts = f"login {email[:120]}"
    if too_many(attempts, limit=10, window_seconds=15 * 60) or too_many("login", limit=100, window_seconds=15 * 60) \
            or too_many(attempts, limit=50, window_seconds=15 * 60, per_address=False):  # many addresses, one account
        return jsonify(error="Too many sign-in attempts. Try again in 15 minutes."), 429
    password = str(data.get("password") or "")
    if not email or not password:
        return jsonify(error="Email and password are required"), 400

    user = query("SELECT * FROM agency_user WHERE email = %s", (email,), one=True)
    right = check_password_hash(user["password_hash"] if user else NO_USER_HASH, password)
    if not user or not right:
        return jsonify(error="Invalid email or password"), 401

    if user["status"] != "Active":
        return jsonify(error="This account is waiting for approval by an Admin"), 403

    forget(attempts)
    log_in(user["user_id"], user["password_hash"])
    return jsonify(user=current_user())


def check_email_free(t, email):
    if t.run("CHECK", "agency_user", "SELECT user_id FROM agency_user WHERE email = %s",
             (email,), "Is the email already used?").fetchone():
        abort(400, description="An account with this email already exists")


@bp.post("/signup")
def signup():
    """
    Customer: creates the account together with its company and logs it in. Both
    rows are saved in one transaction: no company without an account, and no
    account without a company.
    Admin or Developer: the account is saved as Pending and gives no access until
    an Admin approves it. Otherwise any visitor could make themselves an Admin.
    """
    if too_many("signup", limit=40, window_seconds=60 * 60):
        return jsonify(error="Too many new accounts from this network. Try again later."), 429
    data = request.get_json(silent=True) or {}
    full_name = str(data.get("full_name") or "").strip()
    company = str(data.get("company_name") or "").strip()
    role = data.get("role") or "Customer"
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    if role not in ("Customer", "Admin", "Developer"):
        return jsonify(error="Choose Customer, Admin or Developer"), 400
    if role != "Customer":
        company = "-"  # only customers belong to a company
    if not full_name or not company or not email or not password:
        return jsonify(error="Name, company, email and password are required"), 400
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(email) > 120 or len(full_name) > 100 or len(company) > 120:
        return jsonify(error="Enter a valid name, company and email"), 400
    if len(password) < MIN_PASSWORD_LENGTH:
        return jsonify(error=f"Password must be at least {MIN_PASSWORD_LENGTH} characters"), 400

    password_hash = generate_password_hash(password)
    if role != "Customer":
        with Transaction(f"{role} sign-up") as t:
            check_email_free(t, email)
            t.run("INSERT", "agency_user",
                  "INSERT INTO agency_user (full_name, email, password_hash, role, status) "
                  "VALUES (%s, %s, %s, %s, 'Pending')",
                  (full_name, email, password_hash, role), f"New {role} account, waiting for approval")
        return jsonify(pending=True), 201

    with Transaction("Customer sign-up") as t:
        # An existing company is never joined automatically: that would show its
        # invoices to anyone who knows its name. An Admin links such accounts.
        if t.run("CHECK", "client", "SELECT client_id FROM client WHERE company_name = %s",
                 (company,), "Is the company already registered?").fetchone():
            abort(400, description="This company is already registered. Ask the agency to add your account.")
        check_email_free(t, email)
        client_id = t.run(
            "INSERT", "client", "INSERT INTO client (company_name, contact_person, email) VALUES (%s, %s, %s)",
            (company, full_name, email), "New company").lastrowid
        user_id = t.run(
            "INSERT", "agency_user",
            "INSERT INTO agency_user (full_name, email, password_hash, role, client_id) "
            "VALUES (%s, %s, %s, 'Customer', %s)",
            (full_name, email, password_hash, client_id), "New customer account for that company").lastrowid
        t.user_id = user_id
    log_in(user_id, password_hash)
    return jsonify(user=current_user()), 201


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@bp.put("/me")
@roles_required()
def update_me():
    """Users change their own name and password. The current password is always needed for a new one."""
    user = current_user()
    data = request.get_json(silent=True) or {}
    full_name = str(data.get("full_name") or "").strip()
    new_password = str(data.get("new_password") or "")
    if not full_name or len(full_name) > 100:
        return jsonify(error="Enter your name (up to 100 characters)"), 400
    if new_password:
        if too_many(f"password {user['user_id']}", limit=10, window_seconds=15 * 60):
            return jsonify(error="Too many attempts. Try again in 15 minutes."), 429
        saved = query("SELECT password_hash FROM agency_user WHERE user_id = %s", (user["user_id"],), one=True)
        if not check_password_hash(saved["password_hash"], str(data.get("current_password") or "")):
            return jsonify(error="The current password is wrong"), 400
        if len(new_password) < MIN_PASSWORD_LENGTH:
            return jsonify(error=f"Password must be at least {MIN_PASSWORD_LENGTH} characters"), 400
        forget(f"password {user['user_id']}")
    new_hash = generate_password_hash(new_password) if new_password else None
    with Transaction("Edit own account") as t:
        t.run("UPDATE", "agency_user", "UPDATE agency_user SET full_name = %s WHERE user_id = %s",
              (full_name, user["user_id"]), "Change own name")
        if new_password:
            t.run("UPDATE", "agency_user", "UPDATE agency_user SET password_hash = %s WHERE user_id = %s",
                  (new_hash, user["user_id"]), "Change own password")
    if new_hash:
        log_in(user["user_id"], new_hash)  # this browser stays signed in, all others are signed out
    g.pop("user", None)
    return jsonify(user=current_user())


@bp.get("/me")
@roles_required()
def me():
    return jsonify(user=current_user())
