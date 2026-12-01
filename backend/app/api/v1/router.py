from fastapi import APIRouter

from app.api.v1.bank_import import router as bank_import_router
from app.api.v1.health import router as health_router
from app.api.v1.identity import router as auth_router
from app.api.v1.identity import workspace_router
from app.api.v1.personal_finance import router as finance_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(workspace_router)
api_router.include_router(finance_router)
api_router.include_router(bank_import_router)
