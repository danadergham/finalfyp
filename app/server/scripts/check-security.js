import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { createUser, updateUser } from '../services/admin.service.js';
import { db, resetDatabase } from '../db/database.js';
import { HttpError } from '../utils/httpError.js';
import { sameOriginApiGuard } from '../utils/sameOriginApiGuard.js';

resetDatabase({ force: true });

const seedHash = bcrypt.hashSync('password123', 4);
const adminId = db.prepare(`
  INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, active)
  VALUES (?, ?, ?, ?, ?, ?, ?, 1)
`).run('ADM-SEC', 'Security Admin', 'مدير', 'security-admin@lu.edu.lb', seedHash, 'admin', 'cs').lastInsertRowid;

const createdUser = createUser(adminId, {
  universityId: 'TMP-001',
  nameEn: 'Temporary User',
  nameAr: 'مستخدم مؤقت',
  email: 'temporary.user@lu.edu.lb',
  role: 'student',
  department: 'cs',
  active: true,
});
const createdHash = db.prepare('SELECT password_hash AS passwordHash FROM users WHERE id = ?').get(createdUser.id).passwordHash;
assert.notEqual(createdUser.temporaryPassword, 'password123');
assert.ok(bcrypt.compareSync(createdUser.temporaryPassword, createdHash));
assert.equal(bcrypt.compareSync('password123', createdHash), false);

assert.throws(() => updateUser(adminId, adminId, {
  universityId: 'ADM-SEC',
  nameEn: 'Security Admin',
  nameAr: 'مدير',
  email: 'security-admin@lu.edu.lb',
  role: 'admin',
  department: 'cs',
  active: false,
}), HttpError);

const otherAdmin = createUser(adminId, {
  universityId: 'ADM-OTHER',
  nameEn: 'Other Admin',
  nameAr: 'مدير آخر',
  email: 'other-admin@lu.edu.lb',
  role: 'admin',
  department: 'cs',
  active: true,
});
assert.equal(updateUser(adminId, otherAdmin.id, {
  universityId: 'ADM-OTHER',
  nameEn: 'Other Admin',
  nameAr: 'مدير آخر',
  email: 'other-admin@lu.edu.lb',
  role: 'student',
  department: 'cs',
  active: true,
}).ok, true);

function runGuard(req) {
  return new Promise((resolve) => {
    sameOriginApiGuard(req, {}, (error) => resolve(error || null));
  });
}

const sameOriginError = await runGuard({
  method: 'POST',
  path: '/api/admin/users',
  protocol: 'http',
  get: (header) => ({ origin: 'http://localhost:3000', host: 'localhost:3000' })[header.toLowerCase()],
});
assert.equal(sameOriginError, null);

const crossOriginError = await runGuard({
  method: 'POST',
  path: '/api/admin/users',
  protocol: 'http',
  get: (header) => ({ origin: 'https://evil.example', host: 'localhost:3000' })[header.toLowerCase()],
});
assert.equal(crossOriginError.status, 403);
assert.equal(crossOriginError.code, 'CSRF_FORBIDDEN');

console.log('Admin security checks passed.');
