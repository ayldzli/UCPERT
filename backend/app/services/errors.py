class ServiceError(Exception):
    """Base class for business-logic errors. Routers map these to HTTP responses."""

    status_code = 400

    def __init__(self, message: str, details=None, headers: dict[str, str] | None = None):
        super().__init__(message)
        self.message = message
        self.details = details
        self.headers = headers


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


class TooManyRequests(ServiceError):
    status_code = 429

    def __init__(self, message: str, retry_after: int):
        super().__init__(message, headers={"Retry-After": str(retry_after)})
        self.retry_after = retry_after


class ServiceUnavailable(ServiceError):
    status_code = 503
