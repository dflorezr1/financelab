import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.modules.identity.domain.exceptions import (
    AuthenticationError,
    AuthorizationError,
    IdentityError,
    InvalidMembershipError,
)
from app.modules.identity.domain.exceptions import (
    ConflictError as IdentityConflictError,
)
from app.modules.identity.domain.exceptions import (
    NotFoundError as IdentityNotFoundError,
)
from app.modules.personal_finance.domain.exceptions import (
    NotFoundError as FinanceNotFoundError,
)
from app.modules.personal_finance.domain.exceptions import (
    PersistenceError,
    PersonalFinanceError,
)
from app.modules.personal_finance.domain.exceptions import (
    ValidationError as FinanceValidationError,
)

app = FastAPI(title="FinanceLab API", version="0.1.0")
app.include_router(api_router, prefix="/api/v1")
logger = logging.getLogger(__name__)


@app.exception_handler(IdentityError)
async def identity_exception_handler(
    _request: Request,
    exc: IdentityError,
) -> JSONResponse:
    status_code = 409
    if isinstance(exc, AuthenticationError):
        status_code = 401
    elif isinstance(exc, AuthorizationError):
        status_code = 403
    elif isinstance(exc, IdentityNotFoundError):
        status_code = 404
    elif isinstance(exc, (IdentityConflictError, InvalidMembershipError)):
        status_code = 409
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": exc.__class__.__name__.lower(),
                "message": str(exc),
            }
        },
    )


@app.exception_handler(PersonalFinanceError)
async def personal_finance_exception_handler(
    _request: Request,
    exc: PersonalFinanceError,
) -> JSONResponse:
    status_code = 409
    if isinstance(exc, FinanceNotFoundError):
        status_code = 404
    elif isinstance(exc, FinanceValidationError):
        status_code = 422
    elif isinstance(exc, PersistenceError):
        status_code = 500
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": exc.__class__.__name__.lower(),
                "message": (
                    "A persistence error occurred." if status_code == 500 else str(exc)
                ),
            }
        },
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(
    _request: Request,
    exc: HTTPException,
) -> JSONResponse:
    detail = (
        exc.detail
        if isinstance(exc.detail, dict)
        else {
            "code": "http_error",
            "message": str(exc.detail),
        }
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": detail},
        headers=getattr(exc, "headers", None),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    details = [
        {
            "location": error["loc"],
            "type": error["type"],
            "message": error["msg"],
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "validation_error",
                "message": "Invalid request.",
                "details": details,
            }
        },
    )


@app.exception_handler(Exception)
async def unexpected_exception_handler(
    _request: Request,
    exc: Exception,
) -> JSONResponse:
    logger.error("Unhandled API exception (%s)", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "internal_error",
                "message": "An unexpected error occurred.",
            }
        },
    )
