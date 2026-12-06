import argparse
import json
import sys
from uuid import UUID

from sqlalchemy import delete, exists, select
from sqlalchemy.orm import Session

from app.features.budget.models import Budget
from app.features.categories.models import Category, CategoryType
from app.features.categories.schemas import CategoryCreate
from app.features.transactions.models import Transaction
from app.features.users.models import User


def replace_unused_categories(
    db: Session, user_id: UUID, names: list[str], apply: bool
) -> tuple[int, int, int]:
    desired = set(names)
    categories = list(db.scalars(select(Category).where(Category.user_id == user_id)))
    existing = {
        category.name
        for category in categories
        if category.type == CategoryType.EXPENSE
    }
    unused = set(
        db.scalars(
            select(Category.id).where(
                Category.user_id == user_id,
                ~exists().where(
                    Transaction.user_id == user_id,
                    Transaction.category_id == Category.id,
                ),
                ~exists().where(
                    Budget.user_id == user_id,
                    Budget.category_id == Category.id,
                ),
            )
        )
    )
    to_remove = [
        category.id
        for category in categories
        if category.id in unused
        and not (
            category.type == CategoryType.EXPENSE and category.name in desired
        )
    ]
    to_create = sorted(desired - existing)
    if apply:
        if to_remove:
            db.execute(
                delete(Category).where(
                    Category.user_id == user_id,
                    Category.id.in_(to_remove),
                )
            )
        for name in to_create:
            db.add(Category(user_id=user_id, name=name, type=CategoryType.EXPENSE))
        db.commit()
    return len(to_create), len(to_remove), len(categories) - len(to_remove)


def main():
    from app.db.session import SessionLocal

    parser = argparse.ArgumentParser(
        description="Replace unused categories with expense categories from JSON stdin."
    )
    parser.add_argument("--email", required=True, help="Account email")
    parser.add_argument("--apply", action="store_true", help="Commit the changes")
    args = parser.parse_args()

    try:
        raw = json.load(sys.stdin)
        if not isinstance(raw, list) or not raw or any(not isinstance(n, str) for n in raw):
            raise ValueError("Expected a non-empty JSON array of category names.")
        names = [
            CategoryCreate(name=name, type=CategoryType.EXPENSE).name
            for name in raw
        ]
        if len(set(names)) != len(names):
            raise ValueError("Category names must be unique.")
    except ValueError as exc:
        parser.error(str(exc))

    with SessionLocal() as db:
        user = db.scalar(
            select(User)
            .where(User.email == args.email.strip().lower())
            .with_for_update()
        )
        if user is None:
            parser.error("User not found.")
        created, removed, retained = replace_unused_categories(
            db, user.id, names, args.apply
        )
        print(f"Create: {created}; remove unused: {removed}; retain: {retained}.")
        if not args.apply:
            print("Preview only. Add --apply to commit.")


if __name__ == "__main__":
    main()
