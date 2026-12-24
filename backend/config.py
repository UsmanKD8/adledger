"""App settings, read from environment variables or backend/.env (see .env.example)."""
import hashlib
import os
import secrets
import sys
from datetime import timedelta
from urllib.parse import parse_qs, unquote, urlsplit

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))


ON_VERCEL = bool(os.getenv("VERCEL"))


def db_settings():
    """
    Hosted databases: one DATABASE_URL (mysql://user:password@host:port/database),
    with TLS unless the link ends in ?ssl=false. Without it, the separate DB_*
    values are used (local MySQL).
    """
    url = os.getenv("DATABASE_URL", "").strip()
    if url:
        parts = urlsplit(url)
        return {
            "host": parts.hostname, "port": parts.port or 3306,
            "user": unquote(parts.username or ""), "password": unquote(parts.password or ""),
            "name": parts.path.strip("/"),
            "ssl": parse_qs(parts.query).get("ssl", ["true"])[0].lower() != "false",
        }
    return {
        "host": os.getenv("DB_HOST", "127.0.0.1"), "port": int(os.getenv("DB_PORT", "3306")),
        "user": os.getenv("DB_USER", "root"), "password": os.getenv("DB_PASSWORD", ""),
        "name": os.getenv("DB_NAME", "adledger_db"),
        "ssl": os.getenv("DB_SSL", "false").lower() == "true",
    }


DB = db_settings()


def default_secret_key():
    """
    SECRET_KEY signs the login cookie; anyone who knows it can pretend to be
    any user. When it is not set (e.g. on Vercel), derive a stable key from the
    DB password so every serverless instance signs sessions the same way. With
    no DB password either, a public key would be predictable, so use a random
    one (logins then only last until the server restarts).
    """
    if not DB["password"]:
        print("WARNING: SECRET_KEY is not set; using a random key", file=sys.stderr)
        return secrets.token_hex(32)
    return hashlib.sha256((DB["password"] + ":adledger-session").encode()).hexdigest()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY") or default_secret_key()
    DB_HOST = DB["host"]
    DB_PORT = DB["port"]
    DB_USER = DB["user"]
    DB_PASSWORD = DB["password"]
    DB_NAME = DB["name"]
    DB_SSL = DB["ssl"]
    # Optional: the host's CA certificate (PEM text), to also verify the server.
    DB_SSL_CA = os.getenv("DB_SSL_CA", "")
    # Origins allowed to call the API with cookies (the static frontend server).
    CORS_ORIGINS = [o for o in os.getenv("CORS_ORIGINS", "" if ON_VERCEL else "http://localhost:5500").split(",") if o]
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_HTTPONLY = True
    PERMANENT_SESSION_LIFETIME = timedelta(hours=8)  # then sign in again
    # Send the login cookie only at sign-in and sign-out. Otherwise a slow answer that arrives
    # after signing out would bring the old login back.
    SESSION_REFRESH_EACH_REQUEST = False
    MAX_CONTENT_LENGTH = 64 * 1024  # no form here needs more
    # Send the login cookie over HTTPS only. Vercel is always HTTPS; local runs use http.
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", str(ON_VERCEL)).lower() == "true"
