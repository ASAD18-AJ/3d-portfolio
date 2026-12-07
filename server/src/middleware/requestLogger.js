import { performance } from 'node:perf_hooks';

export function requestLogger(logger) {
  return (req, res, next) => {
    const startedAt = performance.now();
    res.once('finish', () => {
      // Do not log raw URLs, queries, headers, bodies, IPs, or driver errors.
      logger.info({
        event: 'http_request',
        requestId: req.id,
        method: req.method,
        route: req.route?.path ?? '<unmatched>',
        statusCode: res.statusCode,
        durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      }, 'Request completed');
    });
    next();
  };
}
