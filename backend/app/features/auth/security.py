import hashlib
import hmac
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError


password_hasher = PasswordHasher()


def verify_password(
    password: str,
    password_hash: str,
) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def generate_csrf_token(session_token: str) -> str:
    return hmac.new(
        session_token.encode(),
        b"financelab-csrf-v1",
        hashlib.sha256,
    ).hexdigest()
