import asyncio
import os
from collections.abc import Iterator
from pathlib import Path
from uuid import uuid4

import httpx2
import pytest
from alembic.config import Config
from sqlalchemy import create_engine, make_url, text
from sqlalchemy.orm import sessionmaker

from alembic import command
from app.api.v1 import bank_import as bank_import_api
from app.api.v1 import dependencies, identity, personal_finance
from app.core.config import settings
from app.main import app
from app.modules.identity.application.services import IdentityService
from app.modules.identity.infrastructure.repositories import (
    SqlAlchemyIdentityUnitOfWork,
)
from app.modules.personal_finance.application.bank_import import BankImportService
from app.modules.personal_finance.application.services import PersonalFinanceService
from app.modules.personal_finance.infrastructure.repositories import (
    SqlAlchemyUnitOfWork,
)


@pytest.fixture
def api_services(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    database_url = os.getenv("FINANCELAB_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip(
            "Set FINANCELAB_TEST_DATABASE_URL to a dedicated PostgreSQL test database."
        )
    test_url = make_url(database_url)
    application_url = make_url(settings.database_url)
    if not test_url.drivername.startswith("postgresql"):
        pytest.fail("FINANCELAB_TEST_DATABASE_URL must use PostgreSQL.")
    if (
        test_url.host,
        test_url.port,
        test_url.database,
    ) == (
        application_url.host,
        application_url.port,
        application_url.database,
    ):
        pytest.fail(
            "FINANCELAB_TEST_DATABASE_URL must be separate "
            "from the application database."
        )

    admin_engine = create_engine(database_url, pool_pre_ping=True)
    schema = f"test_api_{uuid4().hex}"
    test_engine = None
    try:
        dependencies._auth_attempts.clear()
        with admin_engine.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        test_engine = create_engine(
            database_url,
            pool_pre_ping=True,
            connect_args={"options": f"-csearch_path={schema}"},
        )
        with test_engine.connect() as connection:
            config = Config(str(Path(__file__).parents[2] / "alembic.ini"))
            config.attributes["connection"] = connection
            command.upgrade(config, "head")

        session_factory = sessionmaker(
            bind=test_engine,
            autoflush=False,
            expire_on_commit=False,
        )
        identity_service = IdentityService(
            lambda: SqlAlchemyIdentityUnitOfWork(session_factory),
            public_registration_enabled=True,
        )
        finance_service = PersonalFinanceService(
            lambda: SqlAlchemyUnitOfWork(session_factory)
        )
        bank_import_service = BankImportService(
            lambda: SqlAlchemyUnitOfWork(session_factory)
        )
        monkeypatch.setattr(dependencies, "identity_service", identity_service)
        monkeypatch.setattr(dependencies, "finance_service", finance_service)
        monkeypatch.setattr(dependencies, "bank_import_service", bank_import_service)
        monkeypatch.setattr(identity, "identity_service", identity_service)
        monkeypatch.setattr(identity, "finance_service", finance_service)
        monkeypatch.setattr(personal_finance, "identity_service", identity_service)
        monkeypatch.setattr(personal_finance, "finance_service", finance_service)
        monkeypatch.setattr(bank_import_api, "bank_import_service", bank_import_service)
        monkeypatch.setattr(settings, "secure_cookies", False)
        yield
    finally:
        dependencies._auth_attempts.clear()
        if test_engine is not None:
            test_engine.dispose()
        with admin_engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        admin_engine.dispose()


def test_versioned_api_end_to_end_and_workspace_authorization(
    api_services: None,
) -> None:
    async def exercise_api() -> None:
        transport = httpx2.ASGITransport(app=app)
        async with (
            httpx2.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as owner_client,
            httpx2.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as editor_client,
            httpx2.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as viewer_client,
            httpx2.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as outsider_client,
        ):

            async def register(email: str, password: str) -> str:
                response = await owner_client.post(
                    "/api/v1/auth/register",
                    json={"email": email, "password": password},
                )
                assert response.status_code == 201, response.text
                return response.json()["id"]

            owner_id = await register("owner@example.test", "owner-password")
            editor_id = await register("editor@example.test", "editor-password")
            viewer_id = await register("viewer@example.test", "viewer-password")
            await register("outsider@example.test", "outsider-password")

            owner_login = await owner_client.post(
                "/api/v1/auth/login",
                json={
                    "email": "owner@example.test",
                    "password": "owner-password",
                },
            )
            assert owner_login.status_code == 200
            assert owner_client.cookies.get(settings.auth_session_cookie_name)
            session_cookie = owner_login.headers.get_list("set-cookie")
            assert any(
                settings.auth_session_cookie_name in cookie and "HttpOnly" in cookie
                for cookie in session_cookie
            )
            csrf_token = owner_client.cookies[settings.csrf_cookie_name]
            owner_headers = {"X-CSRF-Token": csrf_token}
            current_session = await owner_client.get("/api/v1/auth/session")
            assert current_session.status_code == 200
            assert current_session.json()["user"]["id"] == owner_id

            csrf_response = await owner_client.get("/api/v1/auth/csrf")
            assert csrf_response.status_code == 200
            assert (
                csrf_response.json()["csrf_token"]
                == owner_client.cookies[settings.csrf_cookie_name]
            )
            owner_headers = {
                "X-CSRF-Token": owner_client.cookies[settings.csrf_cookie_name]
            }
            missing_csrf = await owner_client.post(
                "/api/v1/workspaces",
                json={"name": "No CSRF"},
            )
            assert missing_csrf.status_code == 403
            assert missing_csrf.json()["error"]["code"] == "csrf_failed"

            workspace_response = await owner_client.post(
                "/api/v1/workspaces",
                json={"name": "Household"},
                headers=owner_headers,
            )
            assert workspace_response.status_code == 201
            workspace_id = workspace_response.json()["id"]
            empty_account_list = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts"
            )
            assert empty_account_list.status_code == 200
            assert empty_account_list.json() == []
            workspace_list = await owner_client.get("/api/v1/workspaces")
            assert workspace_list.status_code == 200
            assert workspace_list.json()[0]["id"] == workspace_id

            for user_id, role in ((editor_id, "EDITOR"), (viewer_id, "VIEWER")):
                member_response = await owner_client.post(
                    f"/api/v1/workspaces/{workspace_id}/members",
                    json={"user_id": user_id, "role": role},
                    headers=owner_headers,
                )
                assert member_response.status_code == 201
            member_update = await owner_client.patch(
                f"/api/v1/workspaces/{workspace_id}/members/{editor_id}",
                json={"role": "EDITOR"},
                headers=owner_headers,
            )
            assert member_update.status_code == 200

            for client, email, password in (
                (editor_client, "editor@example.test", "editor-password"),
                (viewer_client, "viewer@example.test", "viewer-password"),
                (outsider_client, "outsider@example.test", "outsider-password"),
            ):
                response = await client.post(
                    "/api/v1/auth/login",
                    json={"email": email, "password": password},
                )
                assert response.status_code == 200

            editor_headers = {
                "X-CSRF-Token": editor_client.cookies[settings.csrf_cookie_name]
            }
            editor_member_denied = await editor_client.post(
                f"/api/v1/workspaces/{workspace_id}/members",
                json={"user_id": owner_id, "role": "VIEWER"},
                headers=editor_headers,
            )
            assert editor_member_denied.status_code == 403
            editor_finance_write = await editor_client.post(
                f"/api/v1/workspaces/{workspace_id}/categories",
                json={"name": "Editor category", "kind": "expense"},
                headers=editor_headers,
            )
            assert editor_finance_write.status_code == 201
            viewer_headers = {
                "X-CSRF-Token": viewer_client.cookies[settings.csrf_cookie_name]
            }
            viewer_read = await viewer_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts"
            )
            assert viewer_read.status_code == 200
            viewer_write = await viewer_client.post(
                f"/api/v1/workspaces/{workspace_id}/categories",
                json={"name": "Blocked", "kind": "expense"},
                headers=viewer_headers,
            )
            assert viewer_write.status_code == 403
            viewer_summary = await viewer_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts/summary"
            )
            assert viewer_summary.status_code == 200
            outsider_read = await outsider_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts"
            )
            assert outsider_read.status_code == 403
            outsider_summary = await outsider_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts/summary"
            )
            assert outsider_summary.status_code == 403
            outsider_dashboard = await outsider_client.get(
                f"/api/v1/workspaces/{workspace_id}/dashboard"
            )
            assert outsider_dashboard.status_code == 403

            async def create_account(
                name: str,
                account_type: str,
                account_subtype: str | None = None,
            ) -> dict[str, str]:
                body = {"name": name, "account_type": account_type}
                if account_subtype is not None:
                    body["account_subtype"] = account_subtype
                response = await owner_client.post(
                    f"/api/v1/workspaces/{workspace_id}/accounts",
                    json=body,
                    headers=owner_headers,
                )
                assert response.status_code == 201, response.text
                return response.json()

            cash = await create_account("Cash", "asset", "cash")
            reserve = await create_account("Reserve", "asset", "savings")

            viewer_account_update = await viewer_client.patch(
                f"/api/v1/workspaces/{workspace_id}/accounts/{cash['id']}",
                json={"name": "Blocked cash", "institution": None},
                headers=viewer_headers,
            )
            assert viewer_account_update.status_code == 403
            editor_account_update = await editor_client.patch(
                f"/api/v1/workspaces/{workspace_id}/accounts/{cash['id']}",
                json={"name": "Cash account", "institution": "Local bank"},
                headers=editor_headers,
            )
            assert editor_account_update.status_code == 200
            assert editor_account_update.json()["institution"] == "Local bank"
            owner_account_update = await owner_client.patch(
                f"/api/v1/workspaces/{workspace_id}/accounts/{cash['id']}",
                json={"name": "Cash", "institution": None},
                headers=owner_headers,
            )
            assert owner_account_update.status_code == 200

            income_category_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/categories",
                json={"name": "Salary", "kind": "income"},
                headers=owner_headers,
            )
            expense_category_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/categories",
                json={"name": "Groceries", "kind": "expense"},
                headers=owner_headers,
            )
            assert income_category_response.status_code == 201
            assert expense_category_response.status_code == 201
            category_list = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/categories?limit=1"
            )
            assert category_list.status_code == 200
            assert len(category_list.json()) == 1

            idempotency_key = str(uuid4())
            income_body = {
                "effective_date": "2026-11-30",
                "description": "Monthly salary",
                "receiving_account_id": cash["id"],
                "amount": "123.45000000",
                "category_id": income_category_response.json()["id"],
            }
            income_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/income",
                json=income_body,
                headers={
                    **owner_headers,
                    "Idempotency-Key": idempotency_key,
                },
            )
            assert income_response.status_code == 201
            assert "123.45000000" in {
                posting["amount"] for posting in income_response.json()["postings"]
            }
            assert {
                posting["account_type"]
                for posting in income_response.json()["postings"]
            } == {
                "asset",
                "income",
            }
            replay = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/income",
                json=income_body,
                headers={
                    **owner_headers,
                    "Idempotency-Key": idempotency_key,
                },
            )
            assert replay.status_code == 201
            assert replay.json()["id"] == income_response.json()["id"]
            conflicting_replay = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/income",
                json={**income_body, "description": "Different payload"},
                headers={
                    **owner_headers,
                    "Idempotency-Key": idempotency_key,
                },
            )
            assert conflicting_replay.status_code == 409

            expense_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/expenses",
                json={
                    "effective_date": "2026-11-30",
                    "description": "Groceries",
                    "funding_account_id": cash["id"],
                    "amount": "12.50000000",
                    "category_id": expense_category_response.json()["id"],
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert expense_response.status_code == 201
            dashboard_before_transfer = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/dashboard"
                "?months=12&date_to=2026-11-30"
            )
            assert dashboard_before_transfer.status_code == 200, (
                dashboard_before_transfer.text
            )
            transfer_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/transfers",
                json={
                    "effective_date": "2026-11-30",
                    "description": "Move funds",
                    "source_account_id": cash["id"],
                    "destination_account_id": reserve["id"],
                    "amount": "1.25",
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert transfer_response.status_code == 201
            assert {
                posting["account_type"]
                for posting in transfer_response.json()["postings"]
            } == {
                "asset",
            }
            dashboard_after_transfer = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/dashboard"
                "?months=12&date_to=2026-11-30"
            )
            assert dashboard_after_transfer.status_code == 200
            assert dashboard_after_transfer.json()["income"] == (
                dashboard_before_transfer.json()["income"]
            )
            assert dashboard_after_transfer.json()["expenses"] == (
                dashboard_before_transfer.json()["expenses"]
            )
            financial_summary = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/summary"
            )
            assert financial_summary.status_code == 200
            assert financial_summary.json()["income"] == "123.45000000"
            assert financial_summary.json()["expense"] == "12.50000000"
            visible_accounts = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts"
            )
            assert visible_accounts.status_code == 200
            assert {account["name"] for account in visible_accounts.json()} == {
                "Cash",
                "Reserve",
            }
            opening_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/opening-balances",
                json={
                    "effective_date": "2026-11-30",
                    "account_id": reserve["id"],
                    "amount": "5.00000000",
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert opening_response.status_code == 201
            balance_response = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts/{cash['id']}/balance"
            )
            assert balance_response.status_code == 200
            assert balance_response.json()["balance"] == "109.70000000"

            reversal_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/reversals",
                json={
                    "effective_date": "2026-11-30",
                    "description": "Correct groceries",
                    "entry_id": expense_response.json()["id"],
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert reversal_response.status_code == 201
            assert (
                reversal_response.json()["reversal_of_id"]
                == expense_response.json()["id"]
            )
            assert reversal_response.json()["has_reversal"] is False
            dashboard = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/dashboard"
                "?months=12&date_to=2026-11-30"
            )
            assert dashboard.status_code == 200, dashboard.text
            dashboard_data = dashboard.json()
            assert dashboard_data["income"] == "123.45000000"
            assert dashboard_data["expenses"] == "0.00000000"
            assert dashboard_data["savings"] == "123.45000000"
            assert dashboard_data["savings_rate"] == "100.00"
            assert dashboard_data["net_worth"] == "128.45000000"
            assert dashboard_data["net_worth_at_period_start"] == "0"
            assert dashboard_data["net_worth_change"] == "128.45000000"
            assert dashboard_data["net_worth_change_rate"] is None
            assert dashboard_data["net_worth_history"][-1]["net_worth"] == (
                "128.45000000"
            )
            all_time_dashboard = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/dashboard"
                "?months=0&date_to=2026-11-30"
            )
            assert all_time_dashboard.status_code == 200, all_time_dashboard.text
            all_time_data = all_time_dashboard.json()
            assert all_time_data["date_from"] == "2026-11-01"
            assert all_time_data["period_months"] == 1
            assert {
                account["name"] for account in dashboard_data["composition"]
            } == {"Cash", "Reserve"}
            assert dashboard_data["expenses_by_category"] == [
                {
                    "category_id": expense_category_response.json()["id"],
                    "category_name": "Groceries",
                    "amount": "0.00000000",
                }
            ]
            november = next(
                item
                for item in dashboard_data["monthly_cash_flow"]
                if item["month"] == "2026-11-01"
            )
            assert november["income"] == "123.45000000"
            assert november["expenses"] == "0.00000000"
            assert {
                entry["id"] for entry in dashboard_data["recent_entries"]
            } >= {
                income_response.json()["id"],
                expense_response.json()["id"],
                transfer_response.json()["id"],
                opening_response.json()["id"],
                reversal_response.json()["id"],
            }

            balance_summary = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts/summary"
            )
            assert balance_summary.status_code == 200
            assert balance_summary.json()["currency_code"] == "EUR"
            assert balance_summary.json()["currency_minor_unit"] == 2
            assert balance_summary.json()["assets"] == "128.45000000"
            assert balance_summary.json()["liabilities"] == "0.00000000"
            assert balance_summary.json()["net_worth"] == "128.45000000"
            account_balances = {
                item["account_id"]: item["balance"]
                for item in balance_summary.json()["balances"]
            }
            opening_balance_flags = {
                item["account_id"]: item["has_opening_balance"]
                for item in balance_summary.json()["balances"]
            }
            assert account_balances[cash["id"]] == "122.20000000"
            assert account_balances[reserve["id"]] == "6.25000000"
            assert opening_balance_flags[cash["id"]] is False
            assert opening_balance_flags[reserve["id"]] is True

            viewer_archive = await viewer_client.post(
                f"/api/v1/workspaces/{workspace_id}/accounts/{cash['id']}/archive",
                headers=viewer_headers,
            )
            assert viewer_archive.status_code == 403
            archive_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/accounts/{cash['id']}/archive",
                headers=owner_headers,
            )
            assert archive_response.status_code == 200
            assert archive_response.json()["archived"] is True
            archived_accounts = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts"
            )
            assert any(
                account["id"] == cash["id"] and account["archived"]
                for account in archived_accounts.json()
            )

            entries = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries"
                "?date_from=2026-11-30&date_to=2026-11-30&limit=2"
            )
            assert entries.status_code == 200
            assert len(entries.json()) == 2
            next_entries = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries?limit=2&offset=2"
            )
            assert next_entries.status_code == 200
            assert len(next_entries.json()) == 2
            filtered_income = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries"
                f"?entry_type=income&account_id={cash['id']}"
                f"&category_id={income_category_response.json()['id']}"
            )
            assert filtered_income.status_code == 200
            assert [entry["id"] for entry in filtered_income.json()] == [
                income_response.json()["id"]
            ]
            filtered_income_second_page = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries"
                f"?entry_type=income&limit=1&offset=1"
            )
            assert filtered_income_second_page.status_code == 200
            assert filtered_income_second_page.json() == []
            filtered_expenses = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries?entry_type=expense"
            )
            assert filtered_expenses.status_code == 200
            assert [entry["id"] for entry in filtered_expenses.json()] == [
                expense_response.json()["id"]
            ]
            original_expense = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries"
                f"?account_id={cash['id']}&limit=20"
            )
            original_expense_record = next(
                entry
                for entry in original_expense.json()
                if entry["id"] == expense_response.json()["id"]
            )
            assert original_expense_record["has_reversal"] is True
            filtered_transfers = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries?entry_type=transfer"
            )
            assert filtered_transfers.status_code == 200
            assert [entry["id"] for entry in filtered_transfers.json()] == [
                transfer_response.json()["id"]
            ]
            filtered_opening = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries"
                "?entry_type=opening_balance"
            )
            assert filtered_opening.status_code == 200
            assert [entry["id"] for entry in filtered_opening.json()] == [
                opening_response.json()["id"]
            ]
            filtered_reversals = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries?entry_type=reversal"
            )
            assert filtered_reversals.status_code == 200
            assert [entry["id"] for entry in filtered_reversals.json()] == [
                reversal_response.json()["id"]
            ]
            invalid_date_range = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/entries"
                "?date_from=2026-12-01&date_to=2026-11-01"
            )
            assert invalid_date_range.status_code == 422
            assert invalid_date_range.json()["error"]["code"] == "invalid_date_range"

            summary = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/summary"
                "?date_from=2026-11-30&date_to=2026-11-30"
            )
            assert summary.status_code == 200
            assert summary.json()["entry_count"] == 5
            assert summary.json()["income"] == "123.45000000"
            assert summary.json()["expense"] == "0.00000000"

            profile_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-import-profiles",
                json={
                    "name": "Synthetic CSV",
                    "date_column": "Date",
                    "description_column": "Description",
                    "amount_column": "Amount",
                    "external_id_column": "Reference",
                },
                headers=owner_headers,
            )
            assert profile_response.status_code == 201, profile_response.text
            profile_id = profile_response.json()["id"]
            visible_profiles = await viewer_client.get(
                f"/api/v1/workspaces/{workspace_id}/bank-import-profiles"
            )
            assert visible_profiles.status_code == 200
            assert [profile["id"] for profile in visible_profiles.json()] == [
                profile_id
            ]
            viewer_profile_denied = await viewer_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-import-profiles",
                json={
                    "name": "Viewer cannot create",
                    "date_column": "Date",
                    "description_column": "Description",
                    "amount_column": "Amount",
                },
                headers=viewer_headers,
            )
            assert viewer_profile_denied.status_code == 403
            oversized_upload = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports",
                data={"account_id": reserve["id"], "profile_id": profile_id},
                files={
                    "file": (
                        "oversized-synthetic.csv",
                        b"x" * 10_000_001,
                        "text/csv",
                    )
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert oversized_upload.status_code == 413
            assert oversized_upload.json()["error"]["code"] == "import_file_too_large"

            rule_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-import-rules",
                json={
                    "name": "Payroll rule",
                    "match_value": "Payroll",
                    "match_mode": "contains",
                    "category_id": income_category_response.json()["id"],
                    "operation": "income",
                    "priority": 20,
                },
                headers=owner_headers,
            )
            assert rule_response.status_code == 201, rule_response.text
            rules_response = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/bank-import-rules"
            )
            assert [rule["id"] for rule in rules_response.json()] == [
                rule_response.json()["id"]
            ]

            reconciliation_entry = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/income",
                json={
                    "effective_date": "2026-11-30",
                    "description": "Manual bank reconciliation target",
                    "receiving_account_id": reserve["id"],
                    "amount": "33.33000000",
                    "category_id": income_category_response.json()["id"],
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert reconciliation_entry.status_code == 201
            balance_before_import = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts/{reserve['id']}/balance"
            )
            csv_content = (
                "Date,Description,Amount,Reference\n"
                "2026-11-30,Payroll bonus,20.25000000,synthetic-payroll-01\n"
                "2026-11-30,Manual bank reconciliation target,33.33000000,"
                "synthetic-match-01\n"
            )
            upload_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports",
                data={"account_id": reserve["id"], "profile_id": profile_id},
                files={"file": ("synthetic.csv", csv_content, "text/csv")},
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert upload_response.status_code == 201, upload_response.text
            batch_id = upload_response.json()["id"]
            balance_after_staging = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/accounts/{reserve['id']}/balance"
            )
            assert (
                balance_after_staging.json()["balance"]
                == balance_before_import.json()["balance"]
            )

            preview_first_page = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}"
                "?limit=1&offset=0"
            )
            assert preview_first_page.status_code == 200, preview_first_page.text
            assert preview_first_page.json()["total_rows"] == 2
            assert preview_first_page.json()["filename"] == "synthetic.csv"
            imported_row = preview_first_page.json()["rows"][0]
            assert imported_row["amount"] == "20.25000000"
            assert imported_row["category_id"] == income_category_response.json()["id"]
            assert imported_row["categorization_source"] == "rule"
            preview_second_page = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}"
                "?limit=1&offset=1"
            )
            assert preview_second_page.status_code == 200
            existing_match = next(
                match
                for match in preview_second_page.json()["matches"]
                if match["candidate_entry_id"] == reconciliation_entry.json()["id"]
            )
            assert existing_match["kind"] == "existing_entry"

            first_row_id = imported_row["id"]
            second_row_id = preview_second_page.json()["rows"][0]["id"]
            review_first = await owner_client.patch(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}"
                f"/rows/{first_row_id}",
                json={
                    "resolution": "create",
                    "operation": "income",
                    "category_id": income_category_response.json()["id"],
                },
                headers=owner_headers,
            )
            assert review_first.status_code == 200, review_first.text
            review_second = await owner_client.patch(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}"
                f"/rows/{second_row_id}",
                json={
                    "resolution": "link_existing",
                    "matched_entry_id": reconciliation_entry.json()["id"],
                },
                headers=owner_headers,
            )
            assert review_second.status_code == 200, review_second.text

            rule_update = await owner_client.patch(
                f"/api/v1/workspaces/{workspace_id}/bank-import-rules/"
                f"{rule_response.json()['id']}",
                json={"enabled": False},
                headers=owner_headers,
            )
            assert rule_update.status_code == 200
            assert rule_update.json()["enabled"] is False

            confirmation_key = str(uuid4())
            confirmation = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/confirm",
                json={"row_ids": [first_row_id, second_row_id]},
                headers={**owner_headers, "Idempotency-Key": confirmation_key},
            )
            assert confirmation.status_code == 200, confirmation.text
            assert set(confirmation.json()["journal_entry_ids"]) >= {
                reconciliation_entry.json()["id"]
            }
            confirmation_replay = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/confirm",
                json={"row_ids": [first_row_id, second_row_id]},
                headers={**owner_headers, "Idempotency-Key": confirmation_key},
            )
            assert confirmation_replay.status_code == 200
            assert (
                confirmation_replay.json()["journal_entry_ids"]
                == confirmation.json()["journal_entry_ids"]
            )

            transfer_destination = await create_account(
                "Import transfer destination",
                "asset",
                "savings",
            )
            dashboard_before_import_transfer = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/dashboard"
                "?months=12&date_to=2026-12-02"
            )
            source_transfer_upload = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports",
                data={"account_id": reserve["id"], "profile_id": profile_id},
                files={
                    "file": (
                        "transfer-source.csv",
                        "Date,Description,Amount,Reference\n"
                        "2026-11-30,Transfer to savings,-15.00,transfer-source-01\n",
                        "text/csv",
                    )
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            destination_transfer_upload = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports",
                data={
                    "account_id": transfer_destination["id"],
                    "profile_id": profile_id,
                },
                files={
                    "file": (
                        "transfer-destination.csv",
                        "Date,Description,Amount,Reference\n"
                        "2026-12-02,Transfer received,15.00,transfer-destination-01\n",
                        "text/csv",
                    )
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert source_transfer_upload.status_code == 201
            assert destination_transfer_upload.status_code == 201
            source_transfer_batch = source_transfer_upload.json()["id"]
            destination_transfer_batch = destination_transfer_upload.json()["id"]
            source_transfer_row = (
                await owner_client.get(
                    f"/api/v1/workspaces/{workspace_id}/bank-imports/"
                    f"{source_transfer_batch}"
                )
            ).json()["rows"][0]
            destination_preview = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/"
                f"{destination_transfer_batch}"
            )
            assert destination_preview.status_code == 200
            transfer_match = next(
                match
                for match in destination_preview.json()["matches"]
                if match["kind"] == "transfer_row"
            )
            assert transfer_match["candidate_row_id"] == source_transfer_row["id"]
            transfer_review = await owner_client.patch(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/"
                f"{destination_transfer_batch}/rows/"
                f"{destination_preview.json()['rows'][0]['id']}",
                json={
                    "resolution": "create",
                    "operation": "transfer",
                    "paired_row_id": source_transfer_row["id"],
                },
                headers=owner_headers,
            )
            assert transfer_review.status_code == 200, transfer_review.text
            transfer_confirmation = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/"
                f"{destination_transfer_batch}/confirm",
                json={"row_ids": [destination_preview.json()["rows"][0]["id"]]},
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert transfer_confirmation.status_code == 200, (
                transfer_confirmation.text
            )
            assert len(transfer_confirmation.json()["journal_entry_ids"]) == 1
            dashboard_after_import_transfer = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/dashboard"
                "?months=12&date_to=2026-12-02"
            )
            assert dashboard_after_import_transfer.status_code == 200
            assert dashboard_after_import_transfer.json()["income"] == (
                dashboard_before_import_transfer.json()["income"]
            )
            assert dashboard_after_import_transfer.json()["expenses"] == (
                dashboard_before_import_transfer.json()["expenses"]
            )

            cancelled_upload = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports",
                data={"account_id": reserve["id"], "profile_id": profile_id},
                files={
                    "file": (
                        "cancelled.csv",
                        "Date,Description,Amount,Reference\n"
                        "2026-11-30,Cancelled synthetic row,9.99,cancelled-01\n",
                        "text/csv",
                    )
                },
                headers={**owner_headers, "Idempotency-Key": str(uuid4())},
            )
            assert cancelled_upload.status_code == 201
            cancelled_batch_id = cancelled_upload.json()["id"]
            cancel_response = await owner_client.post(
                f"/api/v1/workspaces/{workspace_id}/bank-imports/"
                f"{cancelled_batch_id}/cancel",
                headers=owner_headers,
            )
            assert cancel_response.status_code == 200
            assert cancel_response.json()["status"] == "cancelled"

            import_history = await owner_client.get(
                f"/api/v1/workspaces/{workspace_id}/bank-imports?limit=1&offset=0"
            )
            assert import_history.status_code == 200
            assert import_history.json()["total"] == 4
            assert len(import_history.json()["items"]) == 1
            outsider_import_history = await outsider_client.get(
                f"/api/v1/workspaces/{workspace_id}/bank-imports"
            )
            assert outsider_import_history.status_code == 403

            logout = await owner_client.post(
                "/api/v1/auth/logout",
                headers=owner_headers,
            )
            assert logout.status_code == 204
            assert (await owner_client.get("/api/v1/auth/session")).status_code == 401

            failures = [
                await owner_client.post(
                    "/api/v1/auth/login",
                    json={
                        "email": "rate-limit@example.test",
                        "password": "invalid",
                    },
                )
                for _ in range(5)
            ]
            assert all(response.status_code == 401 for response in failures)
            limited = await owner_client.post(
                "/api/v1/auth/login",
                json={
                    "email": "rate-limit@example.test",
                    "password": "invalid",
                },
            )
            assert limited.status_code == 429
            assert limited.json()["error"]["code"] == "too_many_attempts"

    asyncio.run(exercise_api())
