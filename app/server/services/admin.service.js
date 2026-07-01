import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';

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

export function listCourses() {
  return db.prepare(`
    SELECT id, code, name_en AS nameEn, name_ar AS nameAr, credits, department, room_type_required AS roomTypeRequired, active
    FROM courses
    ORDER BY code
  `).all();
}

export function createCourse(adminId, payload) {
  assertPositive(payload.credits, 'credits');
  const result = runStatement(db.prepare(`
    INSERT INTO courses (code, name_en, name_ar, credits, department, room_type_required, active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `), [payload.code, payload.nameEn, payload.nameAr, payload.credits, payload.department, payload.roomTypeRequired, payload.active ? 1 : 0]);
  audit(adminId, 'Course created', `${payload.code} created.`);
  return { id: result.lastInsertRowid };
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
