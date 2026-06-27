import { findUserById, toSafeUser } from '../services/auth.service.js';
import { httpError } from '../utils/httpError.js';

export function attachCurrentUser(req, _res, next) {
  const userId = req.session?.userId;

  if (userId) {
    const user = findUserById(userId);
    req.user = user && user.active ? toSafeUser(user) : null;

    if (!req.user) {
      delete req.session.userId;
    }
  } else {
    req.user = null;
  }

  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) {
    next(httpError(401, 'UNAUTHENTICATED', 'Please sign in.'));
    return;
  }

  next();
}

export function redirectIfAuthenticated(req, res, next) {
  if (!req.user) {
    next();
    return;
  }

  res.redirect(roleHome(req.user.role));
}

export function roleHome(role) {
  if (role === 'student') return '/student/';
  if (role === 'instructor') return '/instructor/';
  if (role === 'admin') return '/admin/';
  return '/login.html';
}
