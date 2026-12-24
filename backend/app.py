"""
AdLedger Flask backend.

Run:  python app.py   ->  API at http://localhost:5000/api
The frontend folder is also served at http://localhost:5000/ so the whole
app can run from this one server.
"""
import math
import os
from datetime import date, datetime
from decimal import Decimal

import pymysql
from flask import Flask, abort, jsonify, request, send_from_directory
from flask.json.provider import DefaultJSONProvider
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from config import Config
from db import close_db
from routes import auth, crud, customer, reports, settings, transactions
from utils.errors import friendly_message, is_user_error
from utils.rate_limit import too_many

FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))

# Only these file types are public; anything else in the folder (scripts, data) answers 404.
PUBLIC_TYPES = (".html", ".css", ".js", ".svg", ".png", ".webp", ".woff2", ".ico", ".json")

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
    app.register_blueprint(customer.bp)
    app.register_blueprint(transactions.bp)
    app.register_blueprint(settings.bp)
    app.register_blueprint(crud.bp)
    app.teardown_appcontext(close_db)

    @app.before_request
    def guard():
        """Slows down automated scanners and refuses changes started by another website."""
        if not request.path.startswith("/api/"):
            return
        # Signing out must always work, so it is not counted.
        if request.path != "/api/auth/logout" and too_many("api", limit=600, window_seconds=60):
            abort(429, description="Too many requests. Wait a minute and try again")
        if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("Sec-Fetch-Site") == "cross-site":
            abort(403, description="This request came from another website")

    @app.before_request
    def check_json():
        """Every field must be a plain value. "_before" (see crud.py) is compared, never sent to SQL."""
        data = request.get_json(silent=True)
        if data is None:
            return
        if not isinstance(data, dict) or any(
                isinstance(v, (dict, list)) or (isinstance(v, float) and not math.isfinite(v))
                for k, v in data.items() if k != "_before"):
            abort(400, description="The data is not in the expected format")

    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        response.headers.setdefault("Content-Security-Policy", CSP)
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"  # private data stays out of caches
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
        if is_user_error(e):
            return jsonify(error=friendly_message(e)), 400
        app.logger.exception("Database error")
        return jsonify(error=friendly_message(e)), 500

    @app.get("/")
    @app.get("/<path:path>")
    def frontend(path="index.html"):
        if not path.lower().endswith(PUBLIC_TYPES):
            abort(404)
        return send_from_directory(FRONTEND_DIR, path)

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="localhost", port=5000, debug=os.getenv("FLASK_DEBUG") == "1")
