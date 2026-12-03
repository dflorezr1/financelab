import pytest
from fastapi.testclient import TestClient

from app.main import app


def test_openapi_exposes_versioned_identity_and_finance_contracts() -> None:
    openapi = app.openapi()
    paths = openapi["paths"]

    expected_operations = {
        ("/api/v1/health", "get"),
        ("/api/v1/auth/register", "post"),
        ("/api/v1/auth/login", "post"),
        ("/api/v1/auth/logout", "post"),
        ("/api/v1/auth/session", "get"),
        ("/api/v1/auth/csrf", "get"),
        ("/api/v1/workspaces", "get"),
        ("/api/v1/workspaces", "post"),
        ("/api/v1/workspaces/{workspace_id}/members", "post"),
        ("/api/v1/workspaces/{workspace_id}/members/{target_user_id}", "patch"),
        ("/api/v1/workspaces/{workspace_id}/accounts", "get"),
        ("/api/v1/workspaces/{workspace_id}/accounts", "post"),
        ("/api/v1/workspaces/{workspace_id}/accounts/{account_id}", "patch"),
        ("/api/v1/workspaces/{workspace_id}/accounts/{account_id}/archive", "post"),
        ("/api/v1/workspaces/{workspace_id}/accounts/summary", "get"),
        ("/api/v1/workspaces/{workspace_id}/accounts/{account_id}/balance", "get"),
        ("/api/v1/workspaces/{workspace_id}/categories", "get"),
        ("/api/v1/workspaces/{workspace_id}/categories", "post"),
        ("/api/v1/workspaces/{workspace_id}/budgets", "get"),
        ("/api/v1/workspaces/{workspace_id}/budgets/{category_id}", "put"),
        ("/api/v1/workspaces/{workspace_id}/budgets/{category_id}", "delete"),
        ("/api/v1/workspaces/{workspace_id}/income", "post"),
        ("/api/v1/workspaces/{workspace_id}/expenses", "post"),
        ("/api/v1/workspaces/{workspace_id}/transfers", "post"),
        ("/api/v1/workspaces/{workspace_id}/opening-balances", "post"),
        ("/api/v1/workspaces/{workspace_id}/reversals", "post"),
        ("/api/v1/workspaces/{workspace_id}/entries", "get"),
        ("/api/v1/workspaces/{workspace_id}/summary", "get"),
        ("/api/v1/workspaces/{workspace_id}/dashboard", "get"),
    }

    assert {
        (path, method)
        for path, path_item in paths.items()
        for method in path_item
        if method in {"get", "post", "patch", "put", "delete"}
    } == expected_operations

    income_request = openapi["components"]["schemas"]["IncomeRequest"]
    assert income_request["properties"]["amount"]["type"] == "string"
    assert "receiving_account_id" in income_request["properties"]
    assert "income_account_id" not in income_request["properties"]
    assert (
        openapi["components"]["schemas"]["AccountResponse"]["properties"][
            "is_internal"
        ]["type"]
        == "boolean"
    )
    expense_request = openapi["components"]["schemas"]["ExpenseRequest"]
    assert "funding_account_id" in expense_request["properties"]
    assert "expense_account_id" not in expense_request["properties"]
    assert "Idempotency-Key" in str(openapi)
    entry_parameters = paths["/api/v1/workspaces/{workspace_id}/entries"]["get"][
        "parameters"
    ]
    assert {
        parameter["name"] for parameter in entry_parameters
    } >= {"date_from", "date_to", "account_id", "category_id", "entry_type"}
    dashboard_operation = paths["/api/v1/workspaces/{workspace_id}/dashboard"]["get"]
    assert {
        parameter["name"] for parameter in dashboard_operation["parameters"]
    } >= {"months", "date_to"}
    months_parameter_schema = next(
        parameter["schema"]
        for parameter in dashboard_operation["parameters"]
        if parameter["name"] == "months"
    )
    assert months_parameter_schema["default"] == 12
    months_schema_name = months_parameter_schema["$ref"].removeprefix(
        "#/components/schemas/"
    )
    months_schema = openapi["components"]["schemas"][months_schema_name]
    assert months_schema["type"] == "integer"
    assert months_schema["enum"] == [1, 3, 6, 12, 24, 0]
    assert (
        dashboard_operation["responses"]["200"]["content"]["application/json"][
            "schema"
        ]["$ref"]
        == "#/components/schemas/FinancialDashboardResponse"
    )
    budget_operation = paths["/api/v1/workspaces/{workspace_id}/budgets"]["get"]
    assert {
        parameter["name"] for parameter in budget_operation["parameters"]
    } >= {"month"}
    budget_amount = openapi["components"]["schemas"]["MonthlyBudgetRequest"][
        "properties"
    ]["amount"]
    assert budget_amount["type"] == "string"
    assert r"\.\d{1,2}" in budget_amount["pattern"]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "bank-import-profiles"),
        ("POST", "bank-import-profiles"),
        ("GET", "bank-import-rules"),
        ("POST", "bank-import-rules"),
        ("PATCH", "bank-import-rules/00000000-0000-0000-0000-000000000002"),
        ("GET", "bank-imports"),
        ("POST", "bank-imports"),
        ("GET", "bank-imports/00000000-0000-0000-0000-000000000002"),
        (
            "PATCH",
            "bank-imports/00000000-0000-0000-0000-000000000002/"
            "rows/00000000-0000-0000-0000-000000000003",
        ),
        (
            "PATCH",
            "bank-imports/00000000-0000-0000-0000-000000000002/"
            "rows/00000000-0000-0000-0000-000000000003/correction",
        ),
        ("POST", "bank-imports/00000000-0000-0000-0000-000000000002/confirm"),
        ("POST", "bank-imports/00000000-0000-0000-0000-000000000002/cancel"),
    ],
)
def test_bank_import_endpoints_are_removed(method: str, path: str) -> None:
    response = TestClient(app).request(
        method, f"/api/v1/workspaces/00000000-0000-0000-0000-000000000001/{path}"
    )
    assert response.status_code == 404


def test_validation_error_does_not_echo_submitted_credentials() -> None:
    response = TestClient(app).post(
        "/api/v1/auth/login",
        json={"email": "x", "password": "do-not-echo-this"},
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert "do-not-echo-this" not in response.text
