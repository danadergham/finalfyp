import { httpError } from '../utils/httpError.js';

export function requireRole(...allowedRoles) {
  if (allowedRoles.length === 0) {
    throw new Error('requireRole requires at least one role');
  }

  return function roleMiddleware(req, _res, next) {
    if (!req.user) {
      next(httpError(401, 'UNAUTHENTICATED', 'Please sign in.'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(httpError(403, 'FORBIDDEN', 'You do not have access to this resource.'));
      return;
    }

    next();
  };
}
