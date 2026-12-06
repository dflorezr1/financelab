import unittest
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.features.categories.cli import replace_unused_categories


class CategoryImportTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        with self.engine.begin() as connection:
            connection.exec_driver_sql(
                """
                CREATE TABLE categories (
                    id CHAR(32) PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
                    user_id CHAR(32) NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL,
                    icon TEXT, color TEXT, UNIQUE(user_id, name, type)
                )
                """
            )
            connection.exec_driver_sql(
                "CREATE TABLE transactions (user_id CHAR(32), category_id CHAR(32))"
            )
            connection.exec_driver_sql(
                "CREATE TABLE budgets (user_id CHAR(32), category_id CHAR(32))"
            )
        self.session = Session(self.engine)
        self.user, self.other_user = uuid4(), uuid4()
        self.categories = {}
        for owner, name, kind in (
            (self.user, "Existing", "EXPENSE"),
            (self.user, "Unused", "EXPENSE"),
            (self.user, "Old income", "INCOME"),
            (self.user, "Budget category", "EXPENSE"),
            (self.other_user, "Other user", "EXPENSE"),
        ):
            category_id = uuid4()
            self.categories[name] = category_id.hex
            self.session.execute(
                text("INSERT INTO categories (id, user_id, name, type) VALUES (:id, :user, :name, :type)"),
                {"id": category_id.hex, "user": owner.hex, "name": name, "type": kind},
            )
        self.session.execute(
            text("INSERT INTO transactions VALUES (:user, :category)"),
            {"user": self.user.hex, "category": self.categories["Old income"]},
        )
        self.session.execute(
            text("INSERT INTO budgets VALUES (:user, :category)"),
            {"user": self.user.hex, "category": self.categories["Budget category"]},
        )
        self.session.commit()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def category_names(self):
        rows = self.session.execute(
            text("SELECT user_id, name FROM categories")
        ).all()
        return {(row.user_id, row.name) for row in rows}

    def test_preview_and_apply_preserve_used_and_other_users_categories(self):
        before = self.category_names()
        names = ["Existing", "New"]
        self.assertEqual(replace_unused_categories(self.session, self.user, names, False), (1, 1, 3))
        self.assertEqual(self.category_names(), before)

        self.assertEqual(replace_unused_categories(self.session, self.user, names, True), (1, 1, 3))
        self.assertEqual(
            self.category_names(),
            {
                (self.user.hex, "Existing"),
                (self.user.hex, "New"),
                (self.user.hex, "Old income"),
                (self.user.hex, "Budget category"),
                (self.other_user.hex, "Other user"),
            },
        )
        self.assertEqual(replace_unused_categories(self.session, self.user, names, True), (0, 0, 4))


if __name__ == "__main__":
    unittest.main()
