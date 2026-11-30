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
        ("/api/v1/workspaces/{workspace_id}/income", "post"),
        ("/api/v1/workspaces/{workspace_id}/expenses", "post"),
        ("/api/v1/workspaces/{workspace_id}/transfers", "post"),
        ("/api/v1/workspaces/{workspace_id}/opening-balances", "post"),
        ("/api/v1/workspaces/{workspace_id}/reversals", "post"),
        ("/api/v1/workspaces/{workspace_id}/entries", "get"),
        ("/api/v1/workspaces/{workspace_id}/summary", "get"),
    }

    assert {
        (path, method)
        for path, path_item in paths.items()
        for method in path_item
        if method in {"get", "post", "patch", "put", "delete"}
    } == expected_operations

    income_request = openapi["components"]["schemas"]["IncomeRequest"]
    assert income_request["properties"]["amount"]["type"] == "string"
    assert "Idempotency-Key" in str(openapi)


def test_validation_error_does_not_echo_submitted_credentials() -> None:
    response = TestClient(app).post(
        "/api/v1/auth/login",
        json={"email": "x", "password": "do-not-echo-this"},
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert "do-not-echo-this" not in response.text
