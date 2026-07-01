import { Router } from 'express';
import { verifyLogin, findUserByEmail, registerStudent, verifyStaffAndLinkEmail } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../utils/httpError.js';
import { requireEmail, requireString } from '../utils/validation.js';
import { generateOtp, storeOtp, verifyOtp, consumeVerifiedToken } from '../utils/otpStore.js';
import { sendOtpEmail } from '../services/email.service.js';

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
    user = await verifyLogin(email, password);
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

// ── Registration ──────────────────────────────────────────────────────────────

const otpRequestLog = new Map();
const otpRequestLimit = 3;
const otpRequestWindowMs = 15 * 60 * 1000;

function checkOtpRequestRate(email) {
  const key = email.toLowerCase();
  const entry = otpRequestLog.get(key);
  const now = Date.now();
  if (entry && entry.expiresAt > now && entry.count >= otpRequestLimit) {
    throw httpError(429, 'TOO_MANY_OTP_REQUESTS', 'Too many code requests. Please wait before trying again.');
  }
  if (!entry || entry.expiresAt <= now) {
    otpRequestLog.set(key, { count: 1, expiresAt: now + otpRequestWindowMs });
  } else {
    entry.count++;
  }
}

authRouter.post('/register/send-otp', asyncHandler(async (req, res) => {
  const email = requireEmail(req.body.email, 'email');

  checkOtpRequestRate(email);

  if (findUserByEmail(email)) {
    throw httpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
  }

  const otp = generateOtp();
  storeOtp(email, otp);
  await sendOtpEmail(email, otp);

  res.json({ ok: true });
}));

authRouter.post('/register/verify-otp', asyncHandler(async (req, res) => {
  const email = requireEmail(req.body.email, 'email');
  const otp = requireString(req.body.otp, 'otp', { min: 6, max: 6 });

  const result = verifyOtp(email, otp);
  if (!result.ok) {
    const messages = {
      EXPIRED: 'Verification code has expired. Please request a new one.',
      TOO_MANY_ATTEMPTS: 'Too many incorrect attempts. Please request a new code.',
      NOT_FOUND: 'No verification code found for this email. Please request a new one.',
      INVALID: 'Invalid verification code.',
    };
    throw httpError(400, result.reason, messages[result.reason] || 'Invalid code.');
  }

  res.json({ ok: true, token: result.token });
}));

authRouter.post('/register/complete', asyncHandler(async (req, res) => {
  const email = requireEmail(req.body.email, 'email');
  const token = requireString(req.body.token, 'token', { max: 200 });
  const nameAr = requireString(req.body.nameAr, 'nameAr', { max: 255 });
  const nameEn = requireString(req.body.nameEn, 'nameEn', { max: 255 });
  const universityId = requireString(req.body.universityId, 'universityId', { max: 50 });
  const department = requireString(req.body.department, 'department', { max: 100 });
  const password = requireString(req.body.password, 'password', { min: 8, max: 255 });

  if (!consumeVerifiedToken(email, token)) {
    throw httpError(400, 'INVALID_TOKEN', 'Registration session expired. Please start again.');
  }

  const user = registerStudent({ email, nameAr, nameEn, universityId, department, password });
  res.status(201).json({ user });
}));

authRouter.post('/register/verify-staff', asyncHandler(async (req, res) => {
  const email = requireEmail(req.body.email, 'email');
  const token = requireString(req.body.token, 'token', { max: 200 });
  const universityId = requireString(req.body.universityId, 'universityId', { max: 50 });
  const staffPassword = requireString(req.body.staffPassword, 'staffPassword', { max: 255 });
  const role = requireString(req.body.role, 'role', { max: 20 });

  if (!['instructor', 'admin'].includes(role)) {
    throw httpError(400, 'INVALID_ROLE', 'Invalid role.');
  }

  if (!consumeVerifiedToken(email, token)) {
    throw httpError(400, 'INVALID_TOKEN', 'Registration session expired. Please start again.');
  }

  const user = await verifyStaffAndLinkEmail({ email, universityId, staffPassword, role });
  res.status(200).json({ user });
}));
