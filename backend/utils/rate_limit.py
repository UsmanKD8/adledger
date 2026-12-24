"""
Small in-memory limit on login and sign-up attempts per client address, so a
password cannot be guessed by trying thousands of times.

Each server process (or Vercel instance) keeps its own counts, so this slows an
attacker down rather than giving an exact global limit.
"""
import time
from collections import defaultdict, deque

from flask import request

from config import ON_VERCEL

_hits = defaultdict(deque)


def client_ip():
    # Vercel puts the real client address first in X-Forwarded-For. Anywhere else the
    # visitor could write this header to look like a new address each time, so ignore it.
    forwarded = request.headers.get("X-Forwarded-For", "") if ON_VERCEL else ""
    return forwarded.split(",")[0].strip() or request.remote_addr or "unknown"


def too_many(action, limit, window_seconds, per_address=True):
    """Records one attempt and returns True if the limit for this window is exceeded."""
    now = time.monotonic()
    if len(_hits) > 20000:  # keep memory small during an attack
        for key in [k for k, h in list(_hits.items()) if not h or now - h[-1] > 3600]:
            _hits.pop(key, None)
    hits = _hits[(action, client_ip() if per_address else "all")]
    while hits and now - hits[0] > window_seconds:
        hits.popleft()
    if len(hits) >= limit:
        return True
    hits.append(now)
    return False


def forget(action):
    """Clears the count after a successful login."""
    _hits.pop((action, client_ip()), None)
