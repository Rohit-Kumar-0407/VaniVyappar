"""Domain errors mapped to HTTP status codes by the API layer."""


class DomainError(Exception):
    """Base class for expected business-rule failures."""


class NotFoundError(DomainError):
    """Requested entity does not exist in this business scope."""


class InvalidStateError(DomainError):
    """Entity is in a state that does not allow the requested transition."""


class VersionConflictError(DomainError):
    """Draft was edited concurrently (optimistic concurrency failure)."""


class IdempotencyConflictError(DomainError):
    """Idempotency key was already used for a different operation."""


class UndoNotPossibleError(DomainError):
    """Commit cannot be reversed without guessing (state changed since)."""
