import bcrypt from 'bcryptjs';
import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';

export function toSafeUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    universityId: user.university_id,
    nameEn: user.name_en,
    nameAr: user.name_ar,
    email: user.email,
    role: user.role,
    department: user.department,
    active: Boolean(user.active),
  };
}

export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);
}

export function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function verifyLogin(email, password) {
  const user = findUserByEmail(email);

  if (!user || !user.active) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const passwordMatches = bcrypt.compareSync(password, user.password_hash);
  if (!passwordMatches) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  return toSafeUser(user);
}
