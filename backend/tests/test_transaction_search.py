import asyncio
import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi import FastAPI
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.features.transactions import repository


class TransactionSearchTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        with self.engine.begin() as connection:
            connection.exec_driver_sql(
                "CREATE TABLE accounts (id CHAR(32), user_id CHAR(32), name TEXT)"
            )
            connection.exec_driver_sql(
                "CREATE TABLE categories (id CHAR(32), user_id CHAR(32), name TEXT)"
            )
            connection.exec_driver_sql(
                """
                CREATE TABLE transactions (
                    id CHAR(32), user_id CHAR(32), type TEXT, amount NUMERIC,
                    source_account_id CHAR(32), target_account_id CHAR(32),
                    category_id CHAR(32), description TEXT, date DATE,
                    created_at DATETIME, updated_at DATETIME
                )
                """
            )
        self.db = Session(self.engine)
        self.user, self.other = uuid4(), uuid4()
        self.account, self.other_account, self.category = uuid4(), uuid4(), uuid4()
        self.db.execute(text("INSERT INTO accounts VALUES (:id, :user, :name)"), [
            {"id": self.account.hex, "user": self.user.hex, "name": "Cuenta/Especial"},
            {"id": self.other_account.hex, "user": self.other.hex, "name": "Privada"},
        ])
        self.db.execute(text("INSERT INTO categories VALUES (:id, :user, :name)"), [
            {"id": self.category.hex, "user": self.user.hex, "name": "Comida_%"},
        ])

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def add(self, number, description, user=None, account=None, category=None, date="2025-02-01"):
        self.db.execute(text(
            """
            INSERT INTO transactions VALUES
            (:id, :user, 'EXPENSE', 1, :account, NULL, :category,
             :description, :date, '2025-02-01 10:00:00', '2025-02-01 10:00:00')
            """
        ), {
            "id": UUID(int=number).hex,
            "user": (user or self.user).hex,
            "account": (account or self.account).hex,
            "category": category.hex if category else None,
            "description": description,
            "date": date,
        })

    def test_search_is_applied_before_pagination_with_stable_sort_and_user_scope(self):
        for number in range(1, 31):
            self.add(number, "Mercado")
        self.add(31, "No coincide")
        self.add(32, "Mercado", user=self.other, account=self.other_account)
        self.add(33, "Mercado", date="2025-01-01")
        newest = repository.list_transactions(self.db, self.user, search="mercado", limit=25)
        next_page = repository.list_transactions(self.db, self.user, search="mercado", limit=25, offset=25)
        oldest = repository.list_transactions(self.db, self.user, search="mercado", sort="oldest", limit=50)
        self.assertEqual([item.id.int for item in newest], list(range(30, 5, -1)))
        self.assertEqual([item.id.int for item in next_page], [*range(5, 0, -1), 33])
        self.assertEqual([item.id.int for item in oldest], [33, *range(1, 31)])

    def test_search_matches_owned_account_and_category_literally(self):
        self.add(1, "Gasto", category=self.category)
        self.add(2, "100% real")
        self.add(3, "100x real")
        self.add(4, "Invalid cross-user reference", account=self.other_account)
        self.add(5, "100_ real")
        self.assertEqual([item.id.int for item in repository.list_transactions(
            self.db, self.user, search="comida_%"
        )], [1])
        self.assertEqual([item.id.int for item in repository.list_transactions(
            self.db, self.user, search="cuenta/especial"
        )], [5, 3, 2, 1])
        self.assertEqual([item.id.int for item in repository.list_transactions(
            self.db, self.user, search="100%"
        )], [2])
        self.assertEqual([item.id.int for item in repository.list_transactions(
            self.db, self.user, search="100_"
        )], [5])
        self.assertEqual(repository.list_transactions(self.db, self.user, search="privada"), [])

    def test_search_matches_destination_account_of_a_transfer(self):
        destination = uuid4()
        self.db.execute(text("INSERT INTO accounts VALUES (:id, :user, :name)"), {
            "id": destination.hex, "user": self.user.hex, "name": "Destino"
        })
        self.add(1, "Traspaso")
        self.db.execute(text(
            "UPDATE transactions SET type = 'TRANSFER', target_account_id = :target WHERE id = :id"
        ), {"target": destination.hex, "id": UUID(int=1).hex})
        self.assertEqual([item.id.int for item in repository.list_transactions(
            self.db, self.user, search="destino"
        )], [1])

    def test_month_filter_uses_calendar_boundaries_and_intersects_other_filters(self):
        self.add(1, "Match", date="2024-01-31")
        self.add(2, "Match", date="2024-02-01")
        self.add(3, "Match", date="2024-02-29")
        self.add(4, "Match", date="2024-03-01")
        self.add(5, "Match", user=self.other, account=self.other_account, date="2024-02-29")
        month = date(2024, 2, 1)
        self.assertEqual([item.id.int for item in repository.list_transactions(
            self.db, self.user, month=month, search="match"
        )], [3, 2])
        self.assertEqual([item.id.int for item in repository.list_transactions(
            self.db, self.user, month=month, date_from=date(2024, 2, 2)
        )], [3])
        self.assertEqual(repository.list_transactions(
            self.db, self.user, month=month, date_from=date(2024, 3, 1)
        ), [])


with patch.dict("os.environ", {"FINANCELAB_DATABASE_URL": "sqlite://"}):
    from app.db.session import get_db
    from app.features.auth.dependencies import get_current_user
    from app.features.transactions import service
    from app.features.transactions.router import router


async def get_transactions(app, query):
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
        "method": "GET", "scheme": "http", "path": "/transactions",
        "raw_path": b"/transactions", "query_string": query,
        "headers": [(b"host", b"test")], "server": ("test", 80),
        "client": ("test", 1234), "root_path": "",
    }
    messages = []

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    await app(scope, receive, send)
    return next(message["status"] for message in messages if message["type"] == "http.response.start")


class TransactionSearchHttpTests(unittest.TestCase):
    def test_validates_query_and_uses_session_user(self):
        user = SimpleNamespace(id=uuid4())
        db = object()
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: db
        app.dependency_overrides[get_current_user] = lambda: user
        with patch.object(service, "list_transactions", return_value=[]) as listing:
            self.assertEqual(asyncio.run(get_transactions(
                app, b"search=%20Coffee%20&sort=oldest&month=2024-02-01&user_id=ignored"
            )), 200)
            self.assertEqual(listing.call_args.kwargs["user_id"], user.id)
            self.assertEqual(listing.call_args.kwargs["search"], "Coffee")
            self.assertEqual(listing.call_args.kwargs["sort"], "oldest")
            self.assertEqual(listing.call_args.kwargs["month"], date(2024, 2, 1))
            self.assertEqual(asyncio.run(get_transactions(app, b"sort=invalid")), 422)
            self.assertEqual(asyncio.run(get_transactions(app, b"search=" + b"x" * 101)), 422)
            self.assertEqual(asyncio.run(get_transactions(app, b"month=2024-02-15")), 422)
            self.assertEqual(listing.call_count, 1)


if __name__ == "__main__":
    unittest.main()
