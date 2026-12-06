import unittest
from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.features.budget import repository, service


class BudgetCopyTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        with self.engine.begin() as connection:
            connection.exec_driver_sql("PRAGMA foreign_keys=ON")
            connection.exec_driver_sql("CREATE TABLE users (id CHAR(32) PRIMARY KEY)")
            connection.exec_driver_sql(
                """
                CREATE TABLE categories (
                    user_id CHAR(32) NOT NULL,
                    id CHAR(32) NOT NULL,
                    PRIMARY KEY (user_id, id)
                )
                """
            )
            connection.exec_driver_sql(
                """
                CREATE TABLE budgets (
                    id CHAR(32) PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
                    user_id CHAR(32) NOT NULL,
                    category_id CHAR(32) NOT NULL,
                    month DATE NOT NULL,
                    limit_amount NUMERIC NOT NULL,
                    UNIQUE (user_id, category_id, month),
                    FOREIGN KEY (user_id) REFERENCES users(id),
                    FOREIGN KEY (user_id, category_id) REFERENCES categories(user_id, id)
                )
                """
            )
        self.db = Session(self.engine)
        self.user = SimpleNamespace(id=uuid4())
        self.other_user = SimpleNamespace(id=uuid4())
        self.categories = [uuid4(), uuid4()]
        self.other_category = uuid4()
        for owner in (self.user, self.other_user):
            self.db.execute(
                text("INSERT INTO users (id) VALUES (:id)"),
                {"id": owner.id.hex},
            )
        for owner, category in (
            (self.user, self.categories[0]),
            (self.user, self.categories[1]),
            (self.other_user, self.other_category),
        ):
            self.db.execute(
                text("INSERT INTO categories VALUES (:user, :id)"),
                {"user": owner.id.hex, "id": category.hex},
            )
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def add_budget(self, owner, category, month, amount):
        self.db.execute(
            text(
                """
                INSERT INTO budgets (user_id, category_id, month, limit_amount)
                VALUES (:user, :category, :month, :amount)
                """
            ),
            {
                "user": owner.id.hex,
                "category": category.hex,
                "month": month.isoformat(),
                "amount": amount,
            },
        )
        self.db.commit()

    def test_copies_all_limits_across_years_without_other_users_data(self):
        previous, current = date(2024, 12, 1), date(2025, 1, 1)
        self.add_budget(self.user, self.categories[0], previous, "123.45678901")
        self.add_budget(self.user, self.categories[1], previous, "0")
        self.add_budget(self.other_user, self.other_category, previous, "999")

        service.copy_previous_month(self.db, self.user, current)

        copied = repository.list_budgets(self.db, self.user.id, current)
        self.assertEqual(
            {item.category_id: item.limit_amount for item in copied},
            {
                self.categories[0]: Decimal("123.45678901"),
                self.categories[1]: Decimal("0"),
            },
        )
        self.assertEqual(repository.list_budgets(self.db, self.other_user.id, current), [])
        self.assertEqual(len(repository.list_budgets(self.db, self.user.id, previous)), 2)

    def test_existing_destination_is_not_overwritten(self):
        previous, current = date(2024, 12, 1), date(2025, 1, 1)
        self.add_budget(self.user, self.categories[0], previous, "10")
        self.add_budget(self.user, self.categories[1], current, "30")

        with self.assertRaises(service.BudgetCopyConflict):
            service.copy_previous_month(self.db, self.user, current)

        copied = repository.list_budgets(self.db, self.user.id, current)
        self.assertEqual([(item.category_id, item.limit_amount) for item in copied],
                         [(self.categories[1], Decimal("30"))])

    def test_missing_previous_budget_and_invalid_month_are_rejected(self):
        self.add_budget(self.other_user, self.other_category, date(2024, 12, 1), "50")
        with self.assertRaises(service.BudgetCopyConflict):
            service.copy_previous_month(self.db, self.user, date(2025, 1, 1))
        for month in (date(2025, 1, 2), date.min):
            with self.assertRaises(ValueError):
                service.copy_previous_month(self.db, self.user, month)
        self.assertEqual(repository.list_budgets(self.db, self.user.id, date(2025, 1, 1)), [])

    def test_failure_rolls_back_the_entire_copy(self):
        previous, current = date(2024, 12, 1), date(2025, 1, 1)
        self.add_budget(self.user, self.categories[0], previous, "10")
        self.add_budget(self.user, self.categories[1], previous, "20")
        self.db.execute(text(
            """
            CREATE TRIGGER reject_copy BEFORE INSERT ON budgets
            WHEN NEW.month = '2025-01-01' AND NEW.limit_amount = 20
            BEGIN SELECT RAISE(ABORT, 'blocked'); END
            """
        ))
        self.db.commit()

        with self.assertRaises(service.BudgetCopyConflict):
            service.copy_previous_month(self.db, self.user, current)

        self.assertEqual(repository.list_budgets(self.db, self.user.id, current), [])
        self.assertEqual(len(repository.list_budgets(self.db, self.user.id, previous)), 2)


if __name__ == "__main__":
    unittest.main()
