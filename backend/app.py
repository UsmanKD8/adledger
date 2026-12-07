"""
AdLedger Flask backend.

Run:  python app.py   ->  API at http://localhost:5000/api
The frontend folder is also served at http://localhost:5000/ so the whole
app can run from this one server.
"""
import os
from datetime import date, datetime
from decimal import Decimal

import pymysql
from flask import Flask, jsonify, send_from_directory
from flask.json.provider import DefaultJSONProvider
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from config import Config
from db import close_db
from routes import auth, crud, reports, setup

FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))

# MySQL error codes that mean "the data broke a rule" (shown to the user as 400).
USER_ERROR_CODES = {
    1048,  # column cannot be null
    1062,  # duplicate entry (UNIQUE)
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
    "chk_payment_amount": "Payment amount must be more than 0",
}


# Only this site's own scripts may run; pages cannot be shown inside other sites.
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; "
       "base-uri 'self'; form-action 'self'")


class JSONProvider(DefaultJSONProvider):
    """Send dates as YYYY-MM-DD and DECIMAL as numbers (what the frontend expects)."""

    @staticmethod
    def default(o):
        if isinstance(o, (date, datetime)):
            return o.isoformat()
        if isinstance(o, Decimal):
            return float(o)
        return DefaultJSONProvider.default(o)


def create_app():
    app = Flask(__name__, static_folder=None)
    app.json = JSONProvider(app)
    app.config.from_object(Config)
    CORS(app, origins=app.config["CORS_ORIGINS"], supports_credentials=True)

    app.register_blueprint(auth.bp)
    app.register_blueprint(reports.bp)
    app.register_blueprint(setup.bp)
    app.register_blueprint(crud.bp)
    app.teardown_appcontext(close_db)

    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        response.headers.setdefault("Content-Security-Policy", CSP)
        if app.config["SESSION_COOKIE_SECURE"]:
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
        return response

    @app.get("/api/health")
    def health():
        return jsonify(status="ok")

    @app.errorhandler(HTTPException)
    def http_error(e):
        return jsonify(error=e.description), e.code

    @app.errorhandler(pymysql.MySQLError)
    def db_error(e):
        code = e.args[0] if e.args else None
        message = e.args[1] if len(e.args) > 1 else str(e)
        if code == 1451:
            message = "This record is used by other records, so it cannot be deleted"
        elif code == 1452:
            message = "The selected related record does not exist"
        elif code == 1062:
            if "sale.lead_id" in message:
                message = "This lead already has a sale"
            elif "uq_spend_campaign_day" in message:
                message = "This campaign already has a spend record for that date"
            else:
                message = "A record with this value already exists: " + message.split("'")[1]
        elif code == 3819:
            message = next((m for name, m in CHECK_MESSAGES.items() if name in message), message)
        if code in USER_ERROR_CODES:
            return jsonify(error=message), 400
        app.logger.exception("Database error")
        return jsonify(error=f"The database is not available right now (error {code})"), 500

    @app.get("/")
    @app.get("/<path:path>")
    def frontend(path="index.html"):
        return send_from_directory(FRONTEND_DIR, path)

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="localhost", port=5000, debug=True)
