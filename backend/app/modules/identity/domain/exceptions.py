class IdentityError(Exception):
    pass


class AuthenticationError(IdentityError):
    pass


class AuthorizationError(IdentityError):
    pass


class ConflictError(IdentityError):
    pass


class NotFoundError(IdentityError):
    pass


class InvalidMembershipError(IdentityError):
    pass
