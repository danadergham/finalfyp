import { Router } from 'express';
import { verifyLogin } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../utils/httpError.js';
import { requireEmail, requireString } from '../utils/validation.js';

export const authRouter = Router();

const failedLoginAttempts = new Map();
const loginAttemptLimit = 5;
const loginAttemptWindowMs = 15 * 60 * 1000;

function loginAttemptKey(req, email) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return `${ip}:${email.toLowerCase()}`;
}

function getFailedLoginAttempt(key) {
  const attempt = failedLoginAttempts.get(key);
  if (!attempt) return { count: 0, expiresAt: 0 };

  if (attempt.expiresAt <= Date.now()) {
    failedLoginAttempts.delete(key);
    return { count: 0, expiresAt: 0 };
  }

  return attempt;
}

function ensureLoginAllowed(key) {
  const attempt = getFailedLoginAttempt(key);
  if (attempt.count >= loginAttemptLimit) {
    throw httpError(429, 'TOO_MANY_LOGIN_ATTEMPTS', 'Too many login attempts. Please try again later.');
  }
}

function recordFailedLoginAttempt(key) {
  const attempt = getFailedLoginAttempt(key);
  failedLoginAttempts.set(key, {
    count: attempt.count + 1,
    expiresAt: Date.now() + loginAttemptWindowMs,
  });
}

function clearFailedLoginAttempts(key) {
  failedLoginAttempts.delete(key);
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) {
        reject(err);
        return;
      }

      resolve();
    });
  });
}

authRouter.post('/login', asyncHandler(async (req, res) => {
  const email = requireEmail(req.body.email, 'email');
  const password = requireString(req.body.password, 'password', { max: 255 });
  const attemptKey = loginAttemptKey(req, email);
  ensureLoginAllowed(attemptKey);

  let user;
  try {
    user = verifyLogin(email, password);
  } catch (err) {
    recordFailedLoginAttempt(attemptKey);
    throw err;
  }

  await regenerateSession(req);
  clearFailedLoginAttempts(attemptKey);
  req.session.userId = user.id;
  res.json({ user });
}));

authRouter.get('/me', (req, res, next) => {
  if (!req.user) {
    next(httpError(401, 'UNAUTHENTICATED', 'Please sign in.'));
    return;
  }

  res.json({ user: req.user });
});

authRouter.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      next(err);
      return;
    }
    res.clearCookie('lu.sid');
    res.json({ ok: true });
  });
});
