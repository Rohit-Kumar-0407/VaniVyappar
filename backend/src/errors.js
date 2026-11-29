/** Expected business failures. Mapped to HTTP codes in middleware/errorHandler.js. */
export class DomainError extends Error {
  constructor(message, code = 400, name = 'DomainError') {
    super(message);
    this.name = name;
    this.status = code;
  }
}

export class ValidationError extends DomainError {
  constructor(message) {
    super(message, 400, 'ValidationError');
  }
}

export class NotFoundError extends DomainError {
  constructor(message) {
    super(message, 404, 'NotFoundError');
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message) {
    super(message, 401, 'UnauthorizedError');
  }
}

export class ForbiddenError extends DomainError {
  constructor(message) {
    super(message, 403, 'ForbiddenError');
  }
}

export class RateLimitError extends DomainError {
  constructor(message) {
    super(message, 429, 'RateLimitError');
  }
}

export class InvalidStateError extends DomainError {
  constructor(message) {
    super(message, 409, 'InvalidStateError');
  }
}

export class VersionConflictError extends DomainError {
  constructor(message) {
    super(message, 409, 'VersionConflictError');
  }
}

export class IdempotencyConflictError extends DomainError {
  constructor(message) {
    super(message, 409, 'IdempotencyConflictError');
  }
}

export class UndoNotPossibleError extends DomainError {
  constructor(message) {
    super(message.startsWith('cannot undo:') ? message : `cannot undo: ${message}`, 409, 'UndoNotPossibleError');
  }
}

/** Upstream ML/STT failures. Never fall back to a mock. */
export class UpstreamError extends DomainError {
  constructor(message) {
    super(message, 502, 'UpstreamError');
  }
}
