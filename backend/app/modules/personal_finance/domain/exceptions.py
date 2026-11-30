class PersonalFinanceError(Exception):
    """Base class for expected Personal Finance errors."""


class ValidationError(PersonalFinanceError):
    pass


class AmountError(ValidationError):
    pass


class UnbalancedEntryError(ValidationError):
    pass


class AccountArchivedError(ValidationError):
    pass


class InvalidAccountError(ValidationError):
    pass


class InvalidCategoryError(ValidationError):
    pass


class InvalidReversalError(ValidationError):
    pass


class NotFoundError(PersonalFinanceError):
    pass


class ConflictError(PersonalFinanceError):
    pass


class PersistenceError(PersonalFinanceError):
    pass
