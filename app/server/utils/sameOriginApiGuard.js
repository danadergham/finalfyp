import { httpError } from './httpError.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function sameOriginApiGuard(req, _res, next) {
  if (!req.path.startsWith('/api/') || safeMethods.has(req.method)) {
    next();
    return;
  }

  const origin = req.get('origin');
  if (!origin) {
    next();
    return;
  }

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    next(httpError(403, 'CSRF_FORBIDDEN', 'Cross-origin state-changing API requests are not allowed.'));
    return;
  }

  const requestProtocol = req.protocol;
  const requestHost = req.get('host');
  const originProtocol = parsedOrigin.protocol.replace(/:$/, '');

  if (originProtocol !== requestProtocol || parsedOrigin.host !== requestHost) {
    next(httpError(403, 'CSRF_FORBIDDEN', 'Cross-origin state-changing API requests are not allowed.'));
    return;
  }

  next();
}
