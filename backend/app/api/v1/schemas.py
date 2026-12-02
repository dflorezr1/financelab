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


class BankImportProfileCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    date_column: str = Field(min_length=1, max_length=255)
    description_column: str = Field(min_length=1, max_length=255)
    amount_column: str | None = Field(default=None, max_length=255)
    debit_column: str | None = Field(default=None, max_length=255)
    credit_column: str | None = Field(default=None, max_length=255)
    external_id_column: str | None = Field(default=None, max_length=255)
    currency_column: str | None = Field(default=None, max_length=255)
    date_format: str = Field(default="%Y-%m-%d", min_length=1, max_length=64)
    delimiter: str = Field(default=",", min_length=1, max_length=1)
    encoding: str = Field(default="utf-8-sig", min_length=1, max_length=40)
    decimal_separator: str = Field(default=".", min_length=1, max_length=1)
    group_separator: str | None = Field(default=None, min_length=1, max_length=1)
    amount_multiplier: Literal[-1, 1] = 1
    amount_is_balance_change: bool = False


class BankImportProfileResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    name: str
    date_column: str
    description_column: str
    amount_column: str | None
    debit_column: str | None
    credit_column: str | None
    external_id_column: str | None
    currency_column: str | None
    date_format: str
    delimiter: str
    encoding: str
    decimal_separator: str
    group_separator: str | None
    amount_multiplier: int
    amount_is_balance_change: bool
    created_at: datetime


class BankImportRuleCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    match_value: str = Field(min_length=1, max_length=255)
    match_mode: Literal["exact", "prefix", "contains"]
    category_id: UUID
    operation: Literal["income", "expense"]
    priority: int = Field(default=100, ge=-32768, le=32767)
    enabled: bool = True


class BankImportRuleUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    match_value: str | None = Field(default=None, min_length=1, max_length=255)
    match_mode: Literal["exact", "prefix", "contains"] | None = None
    category_id: UUID | None = None
    operation: Literal["income", "expense"] | None = None
    priority: int | None = Field(default=None, ge=-32768, le=32767)
    enabled: bool | None = None


class BankImportRuleResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    name: str
    match_value: str
    match_mode: str
    category_id: UUID
    operation: str
    priority: int
    enabled: bool


class BankImportBatchResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    account_id: UUID
    profile_id: UUID
    file_id: UUID
    status: str
    created_at: datetime
    expires_at: datetime
    confirmed_at: datetime | None


class BankImportRowReviewRequest(BaseModel):
    resolution: Literal["create", "link_existing", "exclude"]
    operation: Literal["income", "expense", "transfer", "refund"] | None = None
    category_id: UUID | None = None
    counter_account_id: UUID | None = None
    paired_row_id: UUID | None = None
    matched_entry_id: UUID | None = None
    refund_of_id: UUID | None = None


class BankImportRowCorrectionRequest(BaseModel):
    effective_date: date
    description: str = Field(min_length=1, max_length=500)
    amount: str = Field(pattern=r"^-?(?:0|[1-9]\d*)(?:\.\d{1,8})?$")


class BankImportRowResponse(BaseModel):
    id: UUID
    batch_id: UUID
    source_row_number: int
    raw_values: dict[str, object]
    effective_date: date | None
    description: str | None
    amount: str | None
    currency_code: str
    status: str
    issues: list[str]
    operation: str | None
    resolution: str
    category_id: UUID | None
    counter_account_id: UUID | None
    paired_row_id: UUID | None
    matched_entry_id: UUID | None
    refund_of_id: UUID | None
    categorization_source: str | None
    reviewed_at: datetime | None


class BankImportMatchResponse(BaseModel):
    id: UUID
    row_id: UUID
    kind: str
    candidate_row_id: UUID | None
    candidate_entry_id: UUID | None
    evidence: dict[str, object]
    resolved: bool


class BankImportPreviewResponse(BaseModel):
    batch: BankImportBatchResponse
    filename: str
    limit: int
    offset: int
    total_rows: int
    rows: list[BankImportRowResponse]
    matches: list[BankImportMatchResponse]


class BankImportHistoryItemResponse(BankImportBatchResponse):
    filename: str
    total_rows: int


class BankImportHistoryResponse(BaseModel):
    items: list[BankImportHistoryItemResponse]
    limit: int
    offset: int
    total: int


class BankImportConfirmationRequest(BaseModel):
    row_ids: list[UUID] = Field(min_length=1, max_length=1000)


class BankImportConfirmationResponse(BaseModel):
    batch_id: UUID
    journal_entry_ids: list[UUID]
