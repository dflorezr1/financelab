from getpass import getpass

from app.db.session import SessionLocal
from app.features.users.service import create_user


def main():
    email = input("Email: ").strip()
    name = input("Name: ").strip()
    password = getpass("Password: ")
    confirmation = getpass("Confirm password: ")

    if password != confirmation:
        print("Passwords do not match.")
        return

    with SessionLocal() as db:
        try:
            user = create_user(
                db=db,
                email=email,
                password=password,
                name=name or None,
            )
        except ValueError as exc:
            print(exc)
            return

        print(f"User created successfully: {user.email}")


if __name__ == "__main__":
    main()
