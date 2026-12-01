class InvalidCredentialsError(Exception):
    pass


class UserAlreadyExistsError(Exception):
    pass


class UserNotFoundError(Exception):
    pass


class PermissionDeniedError(Exception):
    pass


class InvalidPasswordChangeError(Exception):
    pass
