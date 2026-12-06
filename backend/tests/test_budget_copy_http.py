import asyncio
import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI

with patch.dict("os.environ", {"FINANCELAB_DATABASE_URL": "sqlite://"}):
    from app.db.session import get_db
    from app.features.auth import dependencies, security
    from app.features.budget import service
    from app.features.budget.router import router


async def request(app, cookie=None, csrf=None):
    headers = [(b"host", b"test")]
    if cookie:
        headers.append((b"cookie", f"financelab_session={cookie}".encode()))
    if csrf:
        headers.append((b"x-csrf-token", csrf.encode()))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/budgets/copy-previous",
        "raw_path": b"/budgets/copy-previous",
        "query_string": b"month=2025-01-01",
        "headers": headers,
        "server": ("test", 80),
        "client": ("test", 1234),
        "root_path": "",
    }
    messages = []

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    await app(scope, receive, send)
    return next(message["status"] for message in messages if message["type"] == "http.response.start")


class BudgetCopyHttpTests(unittest.TestCase):
    def test_requires_session_and_csrf_and_uses_authenticated_user(self):
        user = SimpleNamespace(id=uuid4())
        db = SimpleNamespace(get=lambda model, user_id: user if user_id == user.id else None)
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: db
        token = "test-session"
        csrf = security.generate_csrf_token(token)

        with patch.object(dependencies.repository, "get_session", return_value=SimpleNamespace(user_id=user.id)), \
             patch.object(service, "copy_previous_month") as copy:
            self.assertEqual(asyncio.run(request(app)), 401)
            self.assertEqual(asyncio.run(request(app, token, "wrong")), 403)
            self.assertEqual(asyncio.run(request(app, token, csrf)), 204)
            copy.assert_called_once_with(db, user, date(2025, 1, 1))

        with patch.object(dependencies.repository, "get_session", return_value=None), \
             patch.object(service, "copy_previous_month") as copy:
            self.assertEqual(asyncio.run(request(app, token, csrf)), 401)
            copy.assert_not_called()

    def test_copy_conflicts_return_http_409(self):
        user = SimpleNamespace(id=uuid4())
        db = SimpleNamespace(get=lambda model, user_id: user)
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: db
        token = "test-session"
        csrf = security.generate_csrf_token(token)

        with patch.object(dependencies.repository, "get_session", return_value=SimpleNamespace(user_id=user.id)), \
             patch.object(service, "copy_previous_month", side_effect=service.BudgetCopyConflict("occupied")):
            self.assertEqual(asyncio.run(request(app, token, csrf)), 409)


if __name__ == "__main__":
    unittest.main()
