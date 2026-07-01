import bcrypt from 'bcryptjs';
import argon2 from 'argon2';
import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';
import crypto from 'node:crypto';

async function verifyPassword(password, hash) {
  if (hash.startsWith('$argon2')) {
    return argon2.verify(hash, password);
  }
  return bcrypt.compareSync(password, hash);
}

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
    section: user.section || null,
    active: Boolean(user.active),
  };
}

export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);
}

export function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function registerStudent({ email, nameAr, nameEn, universityId, department, password }) {
  if (findUserByEmail(email)) {
    throw httpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
  }

  const takenId = db.prepare('SELECT id FROM users WHERE university_id = ?').get(universityId);
  if (takenId) {
    throw httpError(409, 'UNIVERSITY_ID_TAKEN', 'This student ID is already registered.');
  }

  const passwordHash = bcrypt.hashSync(password, 10);

  const result = db.prepare(`
    INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, active)
    VALUES (?, ?, ?, ?, ?, 'student', ?, 1)
  `).run(
    universityId.trim(),
    nameEn.trim(),
    nameAr.trim(),
    email.toLowerCase(),
    passwordHash,
    department.trim(),
  );

  return toSafeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid));
}

export async function verifyStaffAndLinkEmail({ email, universityId, staffPassword, role }) {
  const staff = db.prepare('SELECT * FROM users WHERE university_id = ?').get(universityId.trim());

  if (!staff) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid university ID or password.');
  }

  if (staff.role !== role) {
    throw httpError(403, 'ROLE_MISMATCH', 'This account is not registered as this role.');
  }

  if (!(await verifyPassword(staffPassword, staff.password_hash))) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid university ID or password.');
  }

  db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email.toLowerCase(), staff.id);

  return toSafeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(staff.id));
}

export async function verifyLogin(email, password) {
  const user = findUserByEmail(email);

  if (!user || !user.active) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const passwordMatches = await verifyPassword(password, user.password_hash);
  if (!passwordMatches) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  return toSafeUser(user);
}
