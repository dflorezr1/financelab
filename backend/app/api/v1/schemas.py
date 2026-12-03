from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ErrorResponse(BaseModel):
    error: dict[str, object]


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=1024)


class RegisterRequest(LoginRequest):
    display_name: str | None = Field(default=None, max_length=120)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    display_name: str | None = None
    status: str


class SessionResponse(BaseModel):
    user: UserResponse


class CsrfResponse(BaseModel):
    csrf_token: str


class WorkspaceCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class WorkspaceResponse(BaseModel):
    id: UUID
    name: str
    status: str
    role: str | None = None


class MemberCreateRequest(BaseModel):
    user_id: UUID
    role: Literal["OWNER", "EDITOR", "VIEWER"]


class MemberUpdateRequest(BaseModel):
    role: Literal["OWNER", "EDITOR", "VIEWER"] | None = None
    status: Literal["active", "suspended"] | None = None


class MemberResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    user_id: UUID
    role: str
    status: str


class AccountCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    account_type: Literal["asset", "liability", "equity", "income", "expense"]
    account_subtype: (
        Literal[
            "cash",
            "checking",
            "savings",
            "brokerage",
            "credit_card",
            "loan",
            "mortgage",
            "opening_balance",
            "other",
        ]
        | None
    ) = None
    institution: str | None = Field(default=None, max_length=160)


class AccountUpdateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    institution: str | None = Field(default=None, max_length=160)


class AccountResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    name: str
    account_type: str
    account_subtype: str | None
    institution: str | None
    currency_id: UUID
    is_internal: bool
    archived: bool
    created_at: datetime
    updated_at: datetime


class CategoryCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    kind: Literal["income", "expense"]


class CategoryResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    name: str
    kind: str
    archived: bool
    created_at: datetime
    updated_at: datetime


class MonthlyBudgetRequest(BaseModel):
    amount: str = Field(
        min_length=1,
        max_length=24,
        pattern=r"^(?:0|[1-9]\d*)(?:\.\d{1,2})?$",
    )


class MonthlyBudgetResponse(BaseModel):
    category_id: UUID
    category_name: str
    month: date
    amount: str
    spent: str
    remaining: str
    percent: str
    progress_width: str
    over_budget: bool


class MonthlyBudgetOverviewResponse(BaseModel):
    month: date
    amount: str
    spent: str
    remaining: str
    percent: str
    progress_width: str
    over_budget: bool
    items: list[MonthlyBudgetResponse]


class PostingResponse(BaseModel):
    id: UUID
    account_id: UUID
    account_type: str
    category_id: UUID | None
    currency_id: UUID
    amount: str


class JournalEntryResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    effective_date: date
    description: str
    postings: list[PostingResponse]
    reversal_of_id: UUID | None
    has_reversal: bool = False
    opening_account_id: UUID | None
    idempotency_key: UUID
    created_at: datetime


class IncomeRequest(BaseModel):
    effective_date: date
    description: str = Field(min_length=1)
    receiving_account_id: UUID
    amount: str = Field(pattern=r"^-?(?:0|[1-9]\d*)(?:\.\d{1,8})?$")
    category_id: UUID | None = None


class ExpenseRequest(BaseModel):
    effective_date: date
    description: str = Field(min_length=1)
    funding_account_id: UUID
    amount: str = Field(pattern=r"^-?(?:0|[1-9]\d*)(?:\.\d{1,8})?$")
    category_id: UUID | None = None


class TransferRequest(BaseModel):
    effective_date: date
    description: str = Field(min_length=1)
    source_account_id: UUID
    destination_account_id: UUID
    amount: str = Field(pattern=r"^-?(?:0|[1-9]\d*)(?:\.\d{1,8})?$")


class OpeningBalanceRequest(BaseModel):
    effective_date: date
    account_id: UUID
    amount: str = Field(pattern=r"^-?(?:0|[1-9]\d*)(?:\.\d{1,8})?$")


class ReversalRequest(BaseModel):
    effective_date: date
    description: str = Field(min_length=1)
    entry_id: UUID


class BalanceResponse(BaseModel):
    account_id: UUID
    balance: str
    effective_date: date | None = None


class AccountBalanceItemResponse(BaseModel):
    account_id: UUID
    balance: str
    has_opening_balance: bool


class AccountBalanceSummaryResponse(BaseModel):
    workspace_id: UUID
    currency_code: str
    currency_minor_unit: int
    assets: str
    liabilities: str
    net_worth: str
    balances: list[AccountBalanceItemResponse]


class FinancialSummaryResponse(BaseModel):
    workspace_id: UUID
    date_from: date | None
    date_to: date | None
    entry_count: int
    income: str
    expense: str
    net: str


class DashboardMonthlyCashFlowResponse(BaseModel):
    month: date
    income: str
    expenses: str
    savings: str
    savings_rate: str | None


class DashboardNetWorthPointResponse(BaseModel):
    month: date
    assets: str
    liabilities: str
    net_worth: str


class DashboardExpenseCategoryResponse(BaseModel):
    category_id: UUID | None
    category_name: str | None
    amount: str


class DashboardCompositionResponse(BaseModel):
    account_id: UUID
    name: str
    account_type: Literal["asset", "liability"]
    amount: str


class FinancialDashboardResponse(BaseModel):
    workspace_id: UUID
    currency_code: str
    currency_minor_unit: int
    period_months: int
    date_from: date
    date_to: date
    income: str
    expenses: str
    savings: str
    savings_rate: str | None
    assets: str
    liabilities: str
    net_worth: str
    net_worth_at_period_start: str
    net_worth_change: str
    net_worth_change_rate: str | None
    monthly_cash_flow: list[DashboardMonthlyCashFlowResponse]
    net_worth_history: list[DashboardNetWorthPointResponse]
    expenses_by_category: list[DashboardExpenseCategoryResponse]
    composition: list[DashboardCompositionResponse]
    recent_entries: list[JournalEntryResponse]
