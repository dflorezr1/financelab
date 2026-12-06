from argon2 import PasswordHasher
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.features.users import repository
from app.features.users.models import User


password_hasher = PasswordHasher()


class UserAlreadyExistsError(ValueError):
    pass


def create_user(
    db: Session,
    email: str,
    password: str,
    name: str | None = None,
    base_currency: str = "EUR",
) -> User:
    email = email.strip().lower()
    base_currency = base_currency.strip().upper()

    if not email or len(email) > 255:
        raise ValueError("Invalid email.")

    if len(password) < 6:
        raise ValueError("Password must contain at least 6 characters.")

    if len(base_currency) != 3:
        raise ValueError("Invalid currency code.")

    if name is not None:
        name = name.strip() or None

        if name is not None and len(name) > 100:
            raise ValueError("Name is too long.")

    if repository.get_by_email(db, email):
        raise UserAlreadyExistsError("User already exists.")

    password_hash = password_hasher.hash(password)

    try:
        user = repository.create_user(
            db=db,
            email=email,
            password_hash=password_hash,
            name=name,
            base_currency=base_currency,
        )

        db.commit()

    except IntegrityError:
        db.rollback()
        if repository.get_by_email(db, email):
            raise UserAlreadyExistsError("User already exists.") from None
        raise

    return user
