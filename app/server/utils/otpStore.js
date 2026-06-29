import crypto from 'node:crypto';

const store = new Map();
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

export function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function storeOtp(email, otp) {
  store.set(email.toLowerCase(), {
    otp,
    expiresAt: Date.now() + OTP_TTL_MS,
    verified: false,
    token: null,
    attempts: 0,
  });
}

export function verifyOtp(email, otp) {
  const key = email.toLowerCase();
  const entry = store.get(key);

  if (!entry) return { ok: false, reason: 'NOT_FOUND' };
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return { ok: false, reason: 'EXPIRED' };
  }
  if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
    return { ok: false, reason: 'TOO_MANY_ATTEMPTS' };
  }
  if (entry.otp !== String(otp)) {
    entry.attempts++;
    return { ok: false, reason: 'INVALID' };
  }

  const token = crypto.randomBytes(24).toString('base64url');
  entry.verified = true;
  entry.token = token;
  return { ok: true, token };
}

export function consumeVerifiedToken(email, token) {
  const key = email.toLowerCase();
  const entry = store.get(key);
  if (!entry || !entry.verified || entry.token !== token) return false;
  store.delete(key);
  return true;
}
