"""Authentication helpers: PBKDF2 password hashes and HMAC-signed tokens.

Environment:
  SAFESPHERE_SECRET            HMAC signing secret (set in production)
  SAFESPHERE_AUTH_REQUIRED     "false" disables the login gate (default: true)
  SAFESPHERE_DEMO_PASSWORD     Initial password for seeded demo accounts
  SAFESPHERE_TOKEN_TTL_SECONDS Token lifetime (default: 43200 = 12 hours)
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time

from app.db import one, q, exec_sql

DEFAULT_DEV_SECRET = "safesphere-local-development-secret-change-in-production"
SECRET = os.environ.get("SAFESPHERE_SECRET") or DEFAULT_DEV_SECRET
AUTH_REQUIRED = (os.environ.get("SAFESPHERE_AUTH_REQUIRED", "true").strip().lower()
                 not in ("0", "false", "no", "off"))
TOKEN_TTL = int(os.environ.get("SAFESPHERE_TOKEN_TTL_SECONDS", "43200") or "43200")
DEMO_PASSWORD = os.environ.get("SAFESPHERE_DEMO_PASSWORD", "SafeSphere@2026")
ITERATIONS = 120_000

# Paths that never require a token.
PUBLIC_PATHS = {"/api/health", "/api/auth/login", "/api/auth/config"}

DEFAULT_USERS = [
    ("U-01", "Ravi Kumar", "safety_officer", "ravi@safesphere.ai"),
    ("U-02", "Priya Sharma", "ehs_manager", "priya@safesphere.ai"),
    ("U-03", "Arjun Mehta", "plant_manager", "arjun@safesphere.ai"),
]


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt}${digest.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        scheme, iterations, salt, expected = stored.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), int(iterations))
        return hmac.compare_digest(digest.hex(), expected)
    except Exception:
        return False


def _public_user(row: dict) -> dict:
    return {"id": row["id"], "name": row["name"], "role": row["role"], "email": row["email"]}


def authenticate(email: str, password: str) -> dict | None:
    email = (email or "").strip().lower()
    if not email or not password:
        return None
    row = one("SELECT * FROM users WHERE lower(email)=?", (email,))
    if not row or not verify_password(password, row.get("password_hash")):
        return None
    return _public_user(row)


def make_token(user: dict) -> tuple[str, int]:
    exp = int(time.time()) + TOKEN_TTL
    payload = {"sub": user["id"], "email": user["email"], "role": user["role"], "name": user["name"], "exp": exp}
    body = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii").rstrip("=")
    sig = hmac.new(SECRET.encode("utf-8"), body.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{body}.{sig}", exp


def decode_token(token: str | None) -> dict | None:
    if not token or "." not in token:
        return None
    body, sig = token.rsplit(".", 1)
    expected = hmac.new(SECRET.encode("utf-8"), body.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        padded = body + "=" * (-len(body) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
    except Exception:
        return None
    if not isinstance(payload, dict) or int(payload.get("exp", 0)) < int(time.time()):
        return None
    return {
        "id": payload.get("sub"),
        "email": payload.get("email"),
        "role": payload.get("role"),
        "name": payload.get("name"),
    }


def user_from_request(request) -> dict | None:
    header = request.headers.get("authorization") or ""
    token = None
    if header.lower().startswith("bearer "):
        token = header[7:].strip()
    if not token:
        token = request.query_params.get("token")
    return decode_token(token)


def ensure_user_credentials():
    """Create any missing seed users and set initial hashes for legacy rows."""
    for uid, name, role, email in DEFAULT_USERS:
        row = one("SELECT * FROM users WHERE id=?", (uid,))
        if not row:
            exec_sql(
                "INSERT INTO users (id, name, role, email, password_hash) VALUES (?,?,?,?,?)",
                (uid, name, role, email, hash_password(DEMO_PASSWORD)),
            )
        elif not row.get("password_hash"):
            exec_sql("UPDATE users SET password_hash=? WHERE id=?", (hash_password(DEMO_PASSWORD), uid))


def list_users() -> list[dict]:
    return [_public_user(r) for r in q("SELECT * FROM users ORDER BY id")]
