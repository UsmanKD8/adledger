"""
Small in-memory limit on login and sign-up attempts per client address, so a
password cannot be guessed by trying thousands of times.

Each server process (or Vercel instance) keeps its own counts, so this slows an
attacker down rather than giving an exact global limit.
"""
import time
from collections import defaultdict, deque

from flask import request

_hits = defaultdict(deque)


def client_ip():
    # Vercel puts the real client address first in X-Forwarded-For.
    forwarded = request.headers.get("X-Forwarded-For", "")
    return forwarded.split(",")[0].strip() or request.remote_addr or "unknown"


def too_many(action, limit, window_seconds):
    """Records one attempt and returns True if the limit for this window is exceeded."""
    now = time.monotonic()
    hits = _hits[(action, client_ip())]
    while hits and now - hits[0] > window_seconds:
        hits.popleft()
    if len(hits) >= limit:
        return True
    hits.append(now)
    return False


def forget(action):
    """Clears the count after a successful login."""
    _hits.pop((action, client_ip()), None)
