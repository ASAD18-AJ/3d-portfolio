import { ApiError } from '../utils/ApiError.js';

const parserErrors = {
  'entity.parse.failed': [400, 'INVALID_JSON', 'Request body must contain valid JSON.'],
  'entity.too.large': [413, 'PAYLOAD_TOO_LARGE', 'JSON request body exceeds the 16 KiB limit.'],
  'charset.unsupported': [415, 'UNSUPPORTED_CHARSET', 'Unsupported request charset.'],
  'encoding.unsupported': [415, 'UNSUPPORTED_ENCODING', 'Compressed request bodies are not supported.'],
  'request.aborted': [400, 'REQUEST_ABORTED', 'Request body was not fully received.'],
  'request.size.invalid': [400, 'INVALID_BODY_SIZE', 'Request body length is invalid.'],
};

export function errorHandler(logger) {
  return (error, req, res, next) => {
    if (res.headersSent) return next(error);

    let safeError = error instanceof ApiError ? error : undefined;
    if (!safeError && Object.hasOwn(parserErrors, error?.type)) {
      safeError = new ApiError(...parserErrors[error.type]);
    }
    safeError ??= new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');

    // Raw errors can include submitted JSON, database URIs, or session secrets.
    logger[safeError.statusCode >= 500 ? 'error' : 'warn']({
      event: 'request_error',
      requestId: req.id,
      code: safeError.code,
      statusCode: safeError.statusCode,
    }, 'Request failed');

    res.status(safeError.statusCode).json({
      success: false,
      error: { code: safeError.code, message: safeError.message, ...(safeError.details ? { details: safeError.details } : {}) },
      requestId: req.id,
    });
  };
}
