"""App settings, read from environment variables or backend/.env (see .env.example)."""
import hashlib
import os
import secrets
import sys

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))


ON_VERCEL = bool(os.getenv("VERCEL"))


def default_secret_key():
    """
    SECRET_KEY signs the login cookie; anyone who knows it can pretend to be
    any user. When it is not set (e.g. on Vercel), derive a stable key from the
    DB password so every serverless instance signs sessions the same way. With
    no DB password either, a public key would be predictable, so use a random
    one (logins then only last until the server restarts).
    """
    db_password = os.getenv("DB_PASSWORD", "")
    if not db_password:
        print("WARNING: SECRET_KEY is not set; using a random key", file=sys.stderr)
        return secrets.token_hex(32)
    return hashlib.sha256((db_password + ":adledger-session").encode()).hexdigest()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY") or default_secret_key()
    DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
    DB_PORT = int(os.getenv("DB_PORT", "3306"))
    DB_USER = os.getenv("DB_USER", "root")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    DB_NAME = os.getenv("DB_NAME", "adledger_db")
    # Hosted MySQL (e.g. Aiven) needs TLS: DB_SSL=true, and optionally the
    # provider's CA certificate (PEM text) in DB_SSL_CA to verify the server.
    DB_SSL = os.getenv("DB_SSL", "false").lower() == "true"
    DB_SSL_CA = os.getenv("DB_SSL_CA", "")
    # Origins allowed to call the API with cookies (the static frontend server).
    CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5500").split(",")
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_HTTPONLY = True
    # Send the login cookie over HTTPS only. Vercel is always HTTPS; local runs use http.
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", str(ON_VERCEL)).lower() == "true"
    # One-time database setup (/api/setup) is switched off unless this is set.
    SETUP_TOKEN = os.getenv("SETUP_TOKEN", "")
