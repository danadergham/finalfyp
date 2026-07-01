import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';
import { sendInstructorWelcomeEmail } from './email.service.js';

const safeFileNamePattern = /^[a-zA-Z0-9._-]+$/;
const scheduleSlots = [
  { day: 'mon', startTime: '08:00', endTime: '09:30' },
  { day: 'mon', startTime: '10:00', endTime: '11:30' },
  { day: 'mon', startTime: '13:00', endTime: '14:30' },
  { day: 'tue', startTime: '08:00', endTime: '09:30' },
  { day: 'tue', startTime: '10:00', endTime: '11:30' },
  { day: 'tue', startTime: '13:00', endTime: '14:30' },
  { day: 'wed', startTime: '08:00', endTime: '09:30' },
  { day: 'wed', startTime: '10:00', endTime: '11:30' },
  { day: 'wed', startTime: '13:00', endTime: '14:30' },
  { day: 'thu', startTime: '08:00', endTime: '09:30' },
  { day: 'thu', startTime: '10:00', endTime: '11:30' },
  { day: 'thu', startTime: '13:00', endTime: '14:30' },
  { day: 'fri', startTime: '08:00', endTime: '09:30' },
  { day: 'fri', startTime: '10:00', endTime: '11:30' },
  { day: 'fri', startTime: '13:00', endTime: '14:30' },
];

function normalizeSqliteError(error) {
  if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    throw httpError(409, 'CONFLICT', 'A record with those unique values already exists.');
  }
  if (error?.code === 'SQLITE_CONSTRAINT_CHECK') {
    throw httpError(400, 'VALIDATION_ERROR', 'One or more values violate database constraints.');
  }
  if (error?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    throw httpError(400, 'INVALID_REFERENCE', 'One or more referenced records do not exist.');
  }
  if (error?.code === 'SQLITE_CONSTRAINT_TRIGGER') {
    throw httpError(400, 'INVALID_REFERENCE', error.message);
  }
  throw error;
}

function runStatement(statement, values) {
  try {
    return statement.run(...values);
  } catch (error) {
    normalizeSqliteError(error);
  }
}

function assertExists(table, id, label) {
  const row = db.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id);
  if (!row) {
    throw httpError(404, 'NOT_FOUND', `${label} not found.`);
  }
  return row;
}

function assertUserRole(id, role, label) {
  const row = db.prepare('SELECT id FROM users WHERE id = ? AND role = ?').get(id, role);
  if (!row) {
    throw httpError(400, 'INVALID_REFERENCE', `${label} must reference a ${role}.`);
  }
  return row;
}

function assertOptionalCourse(courseId) {
  if (courseId !== null) {
    assertExists('courses', courseId, 'Course');
  }
}

function assertOptionalRoom(roomId) {
  if (roomId !== null) {
    assertExists('rooms', roomId, 'Room');
  }
}

function assertPositive(value, fieldName) {
  if (value <= 0) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be greater than 0.`);
  }
}

export function audit(userId, action, details) {
  db.prepare('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)').run(userId, action, details);
}

export function getAdminDashboard() {
  return {
    stats: {
      users: db.prepare('SELECT COUNT(*) AS total FROM users').get().total,
      courses: db.prepare('SELECT COUNT(*) AS total FROM courses WHERE active = 1').get().total,
      rooms: db.prepare('SELECT COUNT(*) AS total FROM rooms WHERE status = ?').get('available').total,
      sections: db.prepare('SELECT COUNT(*) AS total FROM course_sections').get().total,
    },
    auditLogs: listAuditLogs(),
  };
}

export function listUsers() {
  return db.prepare(`
    SELECT id, university_id AS universityId, name_en AS nameEn, name_ar AS nameAr, email, role, department, active
    FROM users
    ORDER BY role, name_en
  `).all();
}

export function createUser(adminId, payload) {
  const temporaryPassword = crypto.randomBytes(18).toString('base64url');
  const temporaryPasswordHash = bcrypt.hashSync(temporaryPassword, 10);
  const result = runStatement(db.prepare(`
    INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `), [payload.universityId, payload.nameEn, payload.nameAr, payload.email, temporaryPasswordHash, payload.role, payload.department, payload.active ? 1 : 0]);
  audit(adminId, 'User created', `${payload.email} created.`);
  return { id: result.lastInsertRowid, temporaryPassword };
}

function generateInstructorInitials(nameEn) {
  // Strip anything that isn't a Latin letter/space/hyphen first, so an
  // Arabic name (or mixed input) never leaks non-Latin characters into the ID.
  const asciiOnly = String(nameEn || '').replace(/[^a-zA-Z\s-]/g, '');
  const parts = asciiOnly.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return (parts[0][0] + parts[0][1]).toUpperCase();
  }
  return 'XX';
}

function nextInstructorNumber(prefix) {
  // DR and IN each maintain their own independent numbering sequence in the
  // existing data (e.g. DR goes up to 100 while IN only reaches 16), so the
  // next number must be scoped to the same prefix, not a single global max.
  const rows = db.prepare("SELECT university_id FROM users WHERE role = 'instructor' AND university_id LIKE ?").all(`${prefix}-%`);
  let max = 0;
  for (const row of rows) {
    const match = /-(\d+)$/.exec(row.university_id || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return max + 1;
}

export async function createInstructor(adminId, payload) {
  const prefix = payload.title === 'doctor' ? 'DR' : 'IN';
  const honorific = payload.title === 'doctor' ? 'د. ' : 'أ. ';
  const initials = generateInstructorInitials(payload.nameEn);
  const number = String(nextInstructorNumber(prefix)).padStart(3, '0');
  const universityId = `${prefix}-${initials}-${number}`;
  const trimmedNameAr = payload.nameAr.trim();
  const nameAr = /^(د\.|أ\.)/.test(trimmedNameAr) ? trimmedNameAr : `${honorific}${trimmedNameAr}`;

  const temporaryPassword = crypto.randomBytes(9).toString('base64url');
  const temporaryPasswordHash = bcrypt.hashSync(temporaryPassword, 10);

  const result = runStatement(db.prepare(`
    INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, active)
    VALUES (?, ?, ?, ?, ?, 'instructor', ?, 1)
  `), [universityId, payload.nameEn, nameAr, payload.email, temporaryPasswordHash, payload.department]);

  audit(adminId, 'Instructor created', `${universityId} (${payload.email}) created.`);

  let emailSent = true;
  let emailError = null;
  try {
    await sendInstructorWelcomeEmail(payload.email, universityId, temporaryPassword);
  } catch (error) {
    emailSent = false;
    emailError = error.message;
  }

  return { id: result.lastInsertRowid, universityId, temporaryPassword, emailSent, emailError };
}

export function deleteInstructor(adminId, id) {
  const user = db.prepare('SELECT id, role, university_id, name_en FROM users WHERE id = ?').get(id);
  if (!user) {
    throw httpError(404, 'NOT_FOUND', 'Instructor not found.');
  }
  if (user.role !== 'instructor') {
    throw httpError(400, 'INVALID_ROLE', 'This user is not an instructor.');
  }

  const sectionCount = db.prepare('SELECT COUNT(*) AS total FROM course_sections WHERE instructor_id = ?').get(id).total;
  if (sectionCount > 0) {
    throw httpError(409, 'HAS_SECTIONS', `Cannot remove ${user.university_id}: they are assigned to ${sectionCount} scheduled section(s). Reassign or remove those sections first.`);
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  audit(adminId, 'Instructor removed', `${user.university_id} (${user.name_en}) removed.`);
  return { ok: true };
}

export async function updateInstructor(adminId, id, payload) {
  const existing = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'instructor'").get(id);
  if (!existing) {
    throw httpError(404, 'NOT_FOUND', 'Instructor not found.');
  }

  const emailChanged = payload.email.toLowerCase() !== existing.email.toLowerCase();

  let universityId = existing.university_id;
  let passwordHash = existing.password_hash;
  let temporaryPassword = null;

  if (emailChanged) {
    // Changing the email means the instructor needs fresh credentials —
    // issue a brand new ID (same DR/IN prefix as before) and password, sent only to the new address.
    const prefixMatch = /^(DR|IN)-/.exec(existing.university_id);
    const prefix = prefixMatch ? prefixMatch[1] : 'IN';
    const initials = generateInstructorInitials(payload.nameEn);
    const number = String(nextInstructorNumber(prefix)).padStart(3, '0');
    universityId = `${prefix}-${initials}-${number}`;
    temporaryPassword = crypto.randomBytes(9).toString('base64url');
    passwordHash = bcrypt.hashSync(temporaryPassword, 10);
  }

  const honorific = universityId.startsWith('DR-') ? 'د. ' : 'أ. ';
  const trimmedNameAr = payload.nameAr.trim();
  const nameAr = /^(د\.|أ\.)/.test(trimmedNameAr) ? trimmedNameAr : `${honorific}${trimmedNameAr}`;

  runStatement(db.prepare(`
    UPDATE users SET university_id = ?, name_en = ?, name_ar = ?, email = ?, password_hash = ?, department = ? WHERE id = ?
  `), [universityId, payload.nameEn, nameAr, payload.email, passwordHash, payload.department, id]);

  audit(adminId, 'Instructor updated', `${universityId} (${payload.email}) updated.${emailChanged ? ' Email changed — new credentials issued.' : ''}`);

  let emailSent = null;
  let emailError = null;
  if (emailChanged) {
    try {
      await sendInstructorWelcomeEmail(payload.email, universityId, temporaryPassword);
      emailSent = true;
    } catch (error) {
      emailSent = false;
      emailError = error.message;
    }
  }

  return { ok: true, emailChanged, universityId, emailSent, emailError };
}

export function updateUser(adminId, id, payload) {
  const existingUser = db.prepare('SELECT id, role, active FROM users WHERE id = ?').get(id);
  if (!existingUser) {
    throw httpError(404, 'NOT_FOUND', 'User not found.');
  }

  const wouldRemoveAdminAccess = payload.role !== 'admin' || !payload.active;
  if (id === adminId && wouldRemoveAdminAccess) {
    throw httpError(403, 'ADMIN_SELF_LOCKOUT', 'You cannot remove your own active admin access.');
  }

  if (existingUser.role === 'admin' && Boolean(existingUser.active) && wouldRemoveAdminAccess) {
    const activeAdmins = db.prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND active = 1").get().total;
    if (activeAdmins <= 1) {
      throw httpError(409, 'LAST_ACTIVE_ADMIN', 'At least one active admin must remain.');
    }
  }

  runStatement(db.prepare(`
    UPDATE users SET university_id = ?, name_en = ?, name_ar = ?, email = ?, role = ?, department = ?, active = ? WHERE id = ?
  `), [payload.universityId, payload.nameEn, payload.nameAr, payload.email, payload.role, payload.department, payload.active ? 1 : 0, id]);
  audit(adminId, 'User updated', `User ${id} updated.`);
  return { ok: true };
}

export function listInstructorCourses() {
  return db.prepare(`
    SELECT ic.instructor_id AS instructorId, m.name_en AS majorEn, c.code
    FROM instructor_courses ic
    JOIN majors m ON m.id = ic.major_id
    JOIN courses c ON c.id = ic.course_id
    ORDER BY ic.instructor_id, m.name_en, c.code
  `).all();
}

export function listCourses() {
  return db.prepare(`
    SELECT id, code, name_en AS nameEn, name_ar AS nameAr, name_fr AS nameFr, credits, semester, department, room_type_required AS roomTypeRequired, active
    FROM courses
    ORDER BY code
  `).all();
}

export function listMajorCourses() {
  return db.prepare(`
    SELECT mc.id, mc.major_id AS majorId, m.name_en AS majorEn, m.name_ar AS majorAr,
           mc.course_id AS courseId, c.code, c.name_en AS courseNameEn, c.name_ar AS courseNameAr, c.name_fr AS courseNameFr,
           c.semester, mc.credits, mc.sessions_per_week AS sessionsPerWeek,
           mc.course_type AS courseType, c.room_type_required AS roomType, c.active
    FROM major_courses mc
    JOIN majors m ON m.id = mc.major_id
    JOIN courses c ON c.id = mc.course_id
    ORDER BY m.name_en, c.semester, c.code
  `).all();
}

export function createCourse(adminId, payload) {
  assertPositive(payload.credits, 'credits');
  const semester = payload.semester || 1;
  const result = runStatement(db.prepare(`
    INSERT INTO courses (code, name_en, name_ar, credits, semester, department, room_type_required, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `), [payload.code, payload.nameEn, payload.nameAr, payload.credits, semester, payload.department, payload.roomTypeRequired, payload.active ? 1 : 0]);
  const courseId = result.lastInsertRowid;
  const major = db.prepare('SELECT id FROM majors WHERE name_en = ?').get(payload.department);
  if (major) {
    runStatement(db.prepare(`
      INSERT INTO major_courses (major_id, course_id, credits, sessions_per_week, course_type)
      VALUES (?, ?, ?, ?, ?)
    `), [major.id, courseId, payload.credits, payload.sessionsPerWeek || 0, payload.courseType || 'Major']);
    if (Array.isArray(payload.instructorIds) && payload.instructorIds.length) {
      const insertIc = db.prepare('INSERT OR IGNORE INTO instructor_courses (instructor_id, major_id, course_id) VALUES (?, ?, ?)');
      for (const instructorId of payload.instructorIds) {
        insertIc.run(instructorId, major.id, courseId);
      }
    }
  }
  audit(adminId, 'Course created', `${payload.code} created.`);
  return { id: courseId };
}

export function updateCourse(adminId, id, payload) {
  assertExists('courses', id, 'Course');
  assertPositive(payload.credits, 'credits');
  runStatement(db.prepare(`
    UPDATE courses SET code = ?, name_en = ?, name_ar = ?, credits = ?, department = ?, room_type_required = ?, active = ? WHERE id = ?
  `), [payload.code, payload.nameEn, payload.nameAr, payload.credits, payload.department, payload.roomTypeRequired, payload.active ? 1 : 0, id]);
  audit(adminId, 'Course updated', `Course ${id} updated.`);
  return { ok: true };
}

export function updateMajorCourse(adminId, mcId, payload) {
  const mc = db.prepare('SELECT * FROM major_courses WHERE id = ?').get(mcId);
  if (!mc) throw Object.assign(new Error('Major-course entry not found.'), { status: 404 });
  assertPositive(payload.credits, 'credits');
  const courseId = mc.course_id;
  const semester = payload.semester || 1;
  runStatement(db.prepare(`
    UPDATE courses SET code = ?, name_en = ?, name_ar = ?, credits = ?, semester = ?, department = ?, room_type_required = ? WHERE id = ?
  `), [payload.code, payload.nameEn, payload.nameAr, payload.credits, semester, payload.department, payload.roomTypeRequired, courseId]);
  const major = db.prepare('SELECT id FROM majors WHERE name_en = ?').get(payload.department);
  const majorId = major ? major.id : mc.major_id;
  runStatement(db.prepare(`
    UPDATE major_courses SET major_id = ?, credits = ?, course_type = ? WHERE id = ?
  `), [majorId, payload.credits, payload.courseType || 'Major', mcId]);
  if (Array.isArray(payload.instructorIds)) {
    db.prepare('DELETE FROM instructor_courses WHERE course_id = ? AND major_id = ?').run(courseId, majorId);
    const insertIc = db.prepare('INSERT OR IGNORE INTO instructor_courses (instructor_id, major_id, course_id) VALUES (?, ?, ?)');
    for (const instructorId of payload.instructorIds) {
      insertIc.run(instructorId, majorId, courseId);
    }
  }
  audit(adminId, 'Course updated', `${payload.code} updated.`);
  return { ok: true };
}

export function deleteCourse(adminId, id) {
  const course = db.prepare('SELECT id, code FROM courses WHERE id = ?').get(id);
  if (!course) {
    throw httpError(404, 'NOT_FOUND', 'Course not found.');
  }

  const sectionCount = db.prepare('SELECT COUNT(*) AS total FROM course_sections WHERE course_id = ?').get(id).total;
  if (sectionCount > 0) {
    throw httpError(409, 'HAS_SECTIONS', `Cannot remove ${course.code}: it has ${sectionCount} scheduled section(s). Remove those sections first.`);
  }

  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  audit(adminId, 'Course removed', `${course.code} removed.`);
  return { ok: true };
}

export function listRooms() {
  return db.prepare('SELECT id, name, capacity, type, equipment_json AS equipmentJson, status FROM rooms ORDER BY name').all();
}

export function createRoom(adminId, payload) {
  assertPositive(payload.capacity, 'capacity');
  const result = runStatement(db.prepare('INSERT INTO rooms (name, capacity, type, equipment_json, status) VALUES (?, ?, ?, ?, ?)'), [
    payload.name, payload.capacity, payload.type, JSON.stringify(payload.equipment), payload.status,
  ]);
  audit(adminId, 'Room created', `${payload.name} created.`);
  return { id: result.lastInsertRowid };
}

export function updateRoom(adminId, id, payload) {
  assertExists('rooms', id, 'Room');
  assertPositive(payload.capacity, 'capacity');
  runStatement(db.prepare('UPDATE rooms SET name = ?, capacity = ?, type = ?, equipment_json = ?, status = ? WHERE id = ?'), [
    payload.name, payload.capacity, payload.type, JSON.stringify(payload.equipment), payload.status, id,
  ]);
  audit(adminId, 'Room updated', `Room ${id} updated.`);
  return { ok: true };
}

export function listSections() {
  return db.prepare(`
    SELECT cs.id, cs.course_id AS courseId, c.code, c.name_en AS courseName, cs.section,
           cs.instructor_id AS instructorId, u.name_en AS instructorName, cs.room_id AS roomId,
           r.name AS room, cs.capacity, cs.semester, cs.day, cs.start_time AS startTime, cs.end_time AS endTime
    FROM course_sections cs
    JOIN courses c ON c.id = cs.course_id
    JOIN users u ON u.id = cs.instructor_id
    LEFT JOIN rooms r ON r.id = cs.room_id
    ORDER BY c.code, cs.section
  `).all();
}

function assertSectionReferences(payload) {
  assertExists('courses', payload.courseId, 'Course');
  assertUserRole(payload.instructorId, 'instructor', 'instructorId');
  assertOptionalRoom(payload.roomId);
  assertPositive(payload.capacity, 'capacity');
  if (payload.startTime >= payload.endTime) {
    throw httpError(400, 'VALIDATION_ERROR', 'startTime must be before endTime.');
  }
}

export function createSection(adminId, payload) {
  assertSectionReferences(payload);
  const result = runStatement(db.prepare(`
    INSERT INTO course_sections (course_id, section, instructor_id, room_id, capacity, semester, day, start_time, end_time)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `), [payload.courseId, payload.section, payload.instructorId, payload.roomId, payload.capacity, payload.semester, payload.day, payload.startTime, payload.endTime]);
  audit(adminId, 'Section created', `Section ${result.lastInsertRowid} created.`);
  return { id: result.lastInsertRowid };
}

export function updateSection(adminId, id, payload) {
  assertExists('course_sections', id, 'Section');
  assertSectionReferences(payload);
  runStatement(db.prepare(`
    UPDATE course_sections SET course_id = ?, section = ?, instructor_id = ?, room_id = ?, capacity = ?, semester = ?, day = ?, start_time = ?, end_time = ? WHERE id = ?
  `), [payload.courseId, payload.section, payload.instructorId, payload.roomId, payload.capacity, payload.semester, payload.day, payload.startTime, payload.endTime, id]);
  audit(adminId, 'Section updated', `Section ${id} updated.`);
  return { ok: true };
}

export function listRegistrations() {
  return db.prepare(`
    SELECT reg.id, reg.student_id AS studentId, s.name_en AS studentName, s.university_id AS universityId,
           reg.section_id AS sectionId, c.code, cs.section, reg.status, reg.created_at AS createdAt
    FROM registrations reg
    JOIN users s ON s.id = reg.student_id
    JOIN course_sections cs ON cs.id = reg.section_id
    JOIN courses c ON c.id = cs.course_id
    ORDER BY reg.created_at DESC, reg.id DESC
  `).all();
}

export function updateRegistration(adminId, id, status) {
  assertExists('registrations', id, 'Registration');
  runStatement(db.prepare('UPDATE registrations SET status = ? WHERE id = ?'), [status, id]);
  audit(adminId, 'Registration updated', `Registration ${id} set to ${status}.`);
  return { ok: true };
}

export function listAnnouncements() {
  return db.prepare(`
    SELECT id, created_by AS createdBy, course_id AS courseId, target_role AS targetRole, title, body, publish_date AS publishDate, status, created_at AS createdAt
    FROM announcements
    ORDER BY publish_date DESC, id DESC
  `).all();
}

export function createAnnouncement(adminId, payload) {
  assertOptionalCourse(payload.courseId);
  const result = runStatement(db.prepare(`
    INSERT INTO announcements (created_by, course_id, target_role, title, body, publish_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `), [adminId, payload.courseId, payload.targetRole, payload.title, payload.body, payload.publishDate, payload.status]);
  audit(adminId, 'Announcement created', `${payload.title} created.`);
  return { id: result.lastInsertRowid };
}

export function updateAnnouncement(adminId, id, payload) {
  assertExists('announcements', id, 'Announcement');
  assertOptionalCourse(payload.courseId);
  runStatement(db.prepare(`
    UPDATE announcements SET course_id = ?, target_role = ?, title = ?, body = ?, publish_date = ?, status = ? WHERE id = ?
  `), [payload.courseId, payload.targetRole, payload.title, payload.body, payload.publishDate, payload.status, id]);
  audit(adminId, 'Announcement updated', `Announcement ${id} updated.`);
  return { ok: true };
}

export function listEvents() {
  return db.prepare(`
    SELECT id, created_by AS createdBy, course_id AS courseId, room_id AS roomId, title, type, event_date AS eventDate, start_time AS startTime, duration_minutes AS durationMinutes, created_at AS createdAt
    FROM events
    ORDER BY event_date DESC, id DESC
  `).all();
}

function assertEventReferences(payload) {
  assertOptionalCourse(payload.courseId);
  assertOptionalRoom(payload.roomId);
  assertPositive(payload.durationMinutes, 'durationMinutes');
}

export function createEvent(adminId, payload) {
  assertEventReferences(payload);
  const result = runStatement(db.prepare(`
    INSERT INTO events (created_by, course_id, room_id, title, type, event_date, start_time, duration_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `), [adminId, payload.courseId, payload.roomId, payload.title, payload.type, payload.eventDate, payload.startTime, payload.durationMinutes]);
  audit(adminId, 'Event created', `${payload.title} created.`);
  return { id: result.lastInsertRowid };
}

export function updateEvent(adminId, id, payload) {
  assertExists('events', id, 'Event');
  assertEventReferences(payload);
  runStatement(db.prepare(`
    UPDATE events SET course_id = ?, room_id = ?, title = ?, type = ?, event_date = ?, start_time = ?, duration_minutes = ? WHERE id = ?
  `), [payload.courseId, payload.roomId, payload.title, payload.type, payload.eventDate, payload.startTime, payload.durationMinutes, id]);
  audit(adminId, 'Event updated', `Event ${id} updated.`);
  return { ok: true };
}

export function listResources() {
  return db.prepare(`
    SELECT res.id, res.instructor_id AS instructorId, res.section_id AS sectionId, res.title, res.type,
           res.file_name AS fileName, res.file_path AS filePath, res.uploaded_at AS uploadedAt
    FROM resources res
    ORDER BY res.uploaded_at DESC, res.id DESC
  `).all();
}

function normalizeFilePath(fileName) {
  if (!safeFileNamePattern.test(fileName) || fileName === '.' || fileName === '..') {
    throw httpError(400, 'INVALID_FILE_NAME', 'File name is invalid.');
  }
  return `/uploads/${fileName}`;
}

function assertResourceReferences(payload) {
  assertUserRole(payload.instructorId, 'instructor', 'instructorId');
  assertExists('course_sections', payload.sectionId, 'Section');
}

export function createResource(adminId, payload) {
  assertResourceReferences(payload);
  const result = runStatement(db.prepare(`
    INSERT INTO resources (instructor_id, section_id, title, type, file_name, file_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `), [payload.instructorId, payload.sectionId, payload.title, payload.type, payload.fileName, normalizeFilePath(payload.fileName)]);
  audit(adminId, 'Resource created', `${payload.title} created.`);
  return { id: result.lastInsertRowid };
}

export function updateResource(adminId, id, payload) {
  assertExists('resources', id, 'Resource');
  assertResourceReferences(payload);
  runStatement(db.prepare(`
    UPDATE resources SET instructor_id = ?, section_id = ?, title = ?, type = ?, file_name = ?, file_path = ? WHERE id = ?
  `), [payload.instructorId, payload.sectionId, payload.title, payload.type, payload.fileName, normalizeFilePath(payload.fileName), id]);
  audit(adminId, 'Resource updated', `Resource ${id} updated.`);
  return { ok: true };
}

export function listAuditLogs() {
  return db.prepare(`
    SELECT audit_logs.id, audit_logs.user_id AS userId, users.name_en AS userName, audit_logs.action, audit_logs.details, audit_logs.created_at AS createdAt
    FROM audit_logs
    LEFT JOIN users ON users.id = audit_logs.user_id
    ORDER BY audit_logs.created_at DESC, audit_logs.id DESC
    LIMIT 100
  `).all();
}

export function generateSchedule(adminId) {
  const sections = db.prepare(`
    SELECT cs.id, cs.instructor_id AS instructorId, cs.capacity, c.room_type_required AS roomTypeRequired
    FROM course_sections cs
    JOIN courses c ON c.id = cs.course_id
    ORDER BY c.code, cs.section, cs.id
  `).all();
  const rooms = db.prepare(`
    SELECT id, type, capacity
    FROM rooms
    WHERE status = 'available'
    ORDER BY capacity, name, id
  `).all();
  const updateSectionSchedule = db.prepare(`
    UPDATE course_sections
    SET room_id = ?, day = ?, start_time = ?, end_time = ?
    WHERE id = ?
  `);

  let updatedSections = 0;
  let skippedSections = 0;
  const occupiedSlots = new Set();
  const occupiedInstructorSlots = new Set();

  const tx = db.transaction(() => {
    sections.forEach((section) => {
      const sufficientRooms = rooms.filter((room) => room.capacity >= section.capacity);
      const candidateRooms = [
        ...sufficientRooms.filter((room) => room.type === section.roomTypeRequired),
        ...sufficientRooms.filter((room) => room.type !== section.roomTypeRequired),
      ];

      let assignment = null;
      for (const room of candidateRooms) {
        const slot = scheduleSlots.find((candidateSlot) => {
          const roomSlotKey = `${room.id}:${candidateSlot.day}:${candidateSlot.startTime}`;
          const instructorSlotKey = `${section.instructorId}:${candidateSlot.day}:${candidateSlot.startTime}`;
          return !occupiedSlots.has(roomSlotKey) && !occupiedInstructorSlots.has(instructorSlotKey);
        });
        if (slot) {
          assignment = { room, slot };
          break;
        }
      }

      if (!assignment) {
        skippedSections += 1;
        return;
      }

      occupiedSlots.add(`${assignment.room.id}:${assignment.slot.day}:${assignment.slot.startTime}`);
      occupiedInstructorSlots.add(`${section.instructorId}:${assignment.slot.day}:${assignment.slot.startTime}`);
      updateSectionSchedule.run(assignment.room.id, assignment.slot.day, assignment.slot.startTime, assignment.slot.endTime, section.id);
      updatedSections += 1;
    });

    audit(adminId, 'Schedule generated', `${updatedSections} section(s) updated; ${skippedSections} section(s) skipped.`);
  });
  tx();

  const message = skippedSections > 0
    ? `Demo schedule generated with ${updatedSections} section(s) updated and ${skippedSections} section(s) skipped.`
    : `Demo schedule generated successfully with ${updatedSections} section(s) updated.`;
  return { ok: true, message, updatedSections, skippedSections };
}

// --------------------------------------------------------------------------
// Sentiment analytics — real data from the `sentiment_results` table populated
// by the Claude analyzer (scripts/score_feedback.py). Replaces the admin panel's
// former mock sentiment data. All queries are read-only better-sqlite3 (sync).
// --------------------------------------------------------------------------
function sentimentResultsAvailable() {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sentiment_results'")
    .get() !== undefined;
}

export function getSentimentAnalytics() {
  // Panel degrades gracefully if the analyzer hasn't scored anything yet.
  if (!sentimentResultsAvailable()) {
    return {
      available: false,
      overall: { positive: 0, neutral: 0, negative: 0, total: 0 },
      byLanguage: [], byCourse: [], byAspect: [], trend: [], recent: [],
      needsReview: 0,
      meta: { scored: 0, totalFeedback: db.prepare('SELECT COUNT(*) AS n FROM feedback').get().n, modelVersion: null },
    };
  }

  const overall = db.prepare(`
    SELECT
      SUM(label = 'positive') AS positive,
      SUM(label = 'neutral')  AS neutral,
      SUM(label = 'negative') AS negative,
      COUNT(*)                AS total
    FROM sentiment_results
  `).get();

  const byLanguage = db.prepare(`
    SELECT lang,
      SUM(label = 'positive') AS positive,
      SUM(label = 'neutral')  AS neutral,
      SUM(label = 'negative') AS negative,
      COUNT(*)                AS total
    FROM sentiment_results
    GROUP BY lang
    ORDER BY total DESC
  `).all();

  const byCourse = db.prepare(`
    SELECT c.code AS courseCode, c.name_en AS courseName,
      SUM(s.label = 'positive') AS positive,
      SUM(s.label = 'neutral')  AS neutral,
      SUM(s.label = 'negative') AS negative,
      COUNT(*)                  AS total,
      ROUND(AVG(s.score), 3)    AS avgScore
    FROM sentiment_results s
    JOIN feedback f        ON f.id = s.feedback_id
    JOIN course_sections cs ON cs.id = f.section_id
    JOIN courses c          ON c.id = cs.course_id
    GROUP BY c.id
    ORDER BY avgScore ASC, total DESC
  `).all();

  // Per-aspect sentiment — unnest the JSON aspect list on each result. This is
  // where mixed "great prof but hard exams" feedback contributes to both sides.
  const byAspect = db.prepare(`
    SELECT ae.value AS aspect,
      SUM(s.label = 'positive') AS positive,
      SUM(s.label = 'neutral')  AS neutral,
      SUM(s.label = 'negative') AS negative,
      COUNT(*)                  AS total
    FROM sentiment_results s, json_each(s.aspects_json) ae
    GROUP BY ae.value
    ORDER BY total DESC
  `).all();

  const trend = db.prepare(`
    SELECT substr(f.created_at, 1, 7) AS month,
      SUM(s.label = 'positive') AS positive,
      SUM(s.label = 'neutral')  AS neutral,
      SUM(s.label = 'negative') AS negative,
      COUNT(*)                  AS total
    FROM sentiment_results s
    JOIN feedback f ON f.id = s.feedback_id
    GROUP BY month
    ORDER BY month ASC
  `).all();

  const needsReview = db.prepare(
    'SELECT COUNT(*) AS n FROM sentiment_results WHERE needs_review = 1'
  ).get().n;

  const recent = db.prepare(`
    SELECT f.id AS feedbackId, f.comment, f.course_rating AS courseRating,
      f.instructor_rating AS instructorRating, f.created_at AS createdAt,
      c.code AS courseCode,
      s.label, s.confidence, s.lang, s.is_arabizi AS isArabizi,
      s.needs_review AS needsReview, s.aspects_json AS aspectsJson
    FROM sentiment_results s
    JOIN feedback f        ON f.id = s.feedback_id
    JOIN course_sections cs ON cs.id = f.section_id
    JOIN courses c          ON c.id = cs.course_id
    ORDER BY f.created_at DESC
    LIMIT 100
  `).all().map((r) => ({ ...r, aspects: JSON.parse(r.aspectsJson || '[]') }));

  const modelVersion = db.prepare(
    'SELECT model_version FROM sentiment_results ORDER BY analyzed_at DESC LIMIT 1'
  ).get()?.model_version ?? null;

  return {
    available: true,
    overall,
    byLanguage,
    byCourse,
    byAspect,
    trend,
    recent,
    needsReview,
    meta: {
      scored: overall.total,
      totalFeedback: db.prepare('SELECT COUNT(*) AS n FROM feedback').get().n,
      modelVersion,
    },
  };
}
