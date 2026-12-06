from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.features.categories.models import Category
from app.features.categories.schemas import CategoryCreate


def list_categories(
    db: Session,
    user_id: UUID,
) -> list[Category]:
    statement = (
        select(Category)
        .where(Category.user_id == user_id)
        .order_by(Category.type, Category.name)
    )

    return list(db.scalars(statement).all())


def get_category(
    db: Session,
    user_id: UUID,
    category_id: UUID,
) -> Category | None:
    statement = select(Category).where(
        Category.id == category_id,
        Category.user_id == user_id,
    )

    return db.scalar(statement)


def create_category(
    db: Session,
    user_id: UUID,
    data: CategoryCreate,
) -> Category:
    category = Category(
        user_id=user_id,
        **data.model_dump(),
    )

    db.add(category)
    db.flush()

    return category
