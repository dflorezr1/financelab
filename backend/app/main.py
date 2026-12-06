from fastapi import FastAPI

from app.features.auth.router import router as auth_router
from app.features.accounts.router import router as accounts_router
from app.features.categories.router import router as categories_router
from app.features.transactions.router import router as transactions_router
from app.features.budget.router import router as budget_router
from app.features.goals.router import router as goals_router
from app.features.home.router import router as home_router
from app.features.evolution.router import router as evolution_router


app = FastAPI(
    title="FinanceLab API",
    version="0.1.0",
)

app.include_router(auth_router, prefix="/api/v1")
app.include_router(accounts_router, prefix="/api/v1")
app.include_router(categories_router, prefix="/api/v1")
app.include_router(transactions_router, prefix="/api/v1")
app.include_router(budget_router, prefix="/api/v1")
app.include_router(goals_router, prefix="/api/v1")
app.include_router(home_router, prefix="/api/v1")
app.include_router(evolution_router, prefix="/api/v1")

@app.get("/api/v1/health")
def health():
    return {"status": "ok"}
