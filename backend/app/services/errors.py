class ServiceError(Exception):
    """Base class for business-logic errors. Routers map these to HTTP responses."""

    status_code = 400

    def __init__(self, message: str, details=None):
        super().__init__(message)
        self.message = message
        self.details = details


class ValidationFailed(ServiceError):
    status_code = 400


class UnsupportedFormat(ServiceError):
    status_code = 415


class NotFound(ServiceError):
    status_code = 404


class Conflict(ServiceError):
    status_code = 409


class Unauthorized(ServiceError):
    status_code = 401


class Forbidden(ServiceError):
    status_code = 403


class ServiceUnavailable(ServiceError):
    status_code = 503
