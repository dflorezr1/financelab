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
        ("/api/v1/workspaces/{workspace_id}/bank-import-profiles", "get"),
        ("/api/v1/workspaces/{workspace_id}/bank-import-profiles", "post"),
        ("/api/v1/workspaces/{workspace_id}/bank-import-rules", "get"),
        ("/api/v1/workspaces/{workspace_id}/bank-import-rules", "post"),
        ("/api/v1/workspaces/{workspace_id}/bank-import-rules/{rule_id}", "patch"),
        ("/api/v1/workspaces/{workspace_id}/bank-imports", "get"),
        ("/api/v1/workspaces/{workspace_id}/bank-imports", "post"),
        ("/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}", "get"),
        (
            "/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/rows/{row_id}",
            "patch",
        ),
        (
            "/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/rows/"
            "{row_id}/correction",
            "patch",
        ),
        ("/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/confirm", "post"),
        ("/api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/cancel", "post"),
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
    upload_operation = paths["/api/v1/workspaces/{workspace_id}/bank-imports"]["post"]
    upload_schema = upload_operation["requestBody"]["content"]["multipart/form-data"][
        "schema"
    ]
    upload_schema_ref = upload_schema["$ref"].removeprefix("#/components/schemas/")
    upload_body_schema = openapi["components"]["schemas"][upload_schema_ref]
    assert upload_body_schema["type"] == "object"
    assert {"account_id", "profile_id", "file"} <= set(
        upload_body_schema["properties"]
    )
    row_amount = openapi["components"]["schemas"]["BankImportRowResponse"][
        "properties"
    ]["amount"]
    assert {"type": "string"} in row_amount["anyOf"]


def test_validation_error_does_not_echo_submitted_credentials() -> None:
    response = TestClient(app).post(
        "/api/v1/auth/login",
        json={"email": "x", "password": "do-not-echo-this"},
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert "do-not-echo-this" not in response.text
