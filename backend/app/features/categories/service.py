from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.features.categories import repository
from app.features.categories.models import Category
from app.features.categories.schemas import (
    CategoryCreate,
    CategoryUpdate,
)


def list_categories(
    db: Session,
    user_id: UUID,
) -> list[Category]:
    return repository.list_categories(db, user_id)


def create_category(
    db: Session,
    user_id: UUID,
    data: CategoryCreate,
) -> Category:
    try:
        category = repository.create_category(db, user_id, data)
        db.commit()

    except IntegrityError:
        db.rollback()
        raise ValueError("Unable to create category.") from None

    return category


def update_category(
    db: Session,
    user_id: UUID,
    category_id: UUID,
    data: CategoryUpdate,
) -> Category | None:
    category = repository.get_category(db, user_id, category_id)

    if category is None:
        return None

    category.name = data.name
    category.icon = data.icon
    category.color = data.color

    try:
        db.commit()

    except IntegrityError:
        db.rollback()
        raise ValueError("Unable to update category.") from None

    return category


def delete_category(
    db: Session,
    user_id: UUID,
    category_id: UUID,
) -> bool:
    category = repository.get_category(db, user_id, category_id)

    if category is None:
        return False

    try:
        db.delete(category)
        db.commit()

    except IntegrityError:
        db.rollback()
        raise ValueError("Category is in use.") from None

    return True
