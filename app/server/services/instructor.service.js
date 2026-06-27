import path from 'node:path';
import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';

const safeFileNamePattern = /^[a-zA-Z0-9._-]+$/;

export function getInstructorCourses(instructorId) {
  return db.prepare(`
    SELECT cs.id AS sectionId, c.id AS courseId, c.code, c.name_en AS nameEn, c.name_ar AS nameAr, c.credits,
           cs.section, cs.semester, cs.day, cs.start_time AS startTime, cs.end_time AS endTime,
           r.name AS room, COUNT(reg.id) AS students
    FROM course_sections cs
    JOIN courses c ON c.id = cs.course_id
    LEFT JOIN rooms r ON r.id = cs.room_id
    LEFT JOIN registrations reg ON reg.section_id = cs.id AND reg.status = 'registered'
    WHERE cs.instructor_id = ?
    GROUP BY cs.id
    ORDER BY c.code, cs.section
  `).all(instructorId);
}

export function getInstructorDashboard(instructorId) {
  const courses = getInstructorCourses(instructorId);
  const totalStudents = courses.reduce((sum, course) => sum + course.students, 0);

  return { stats: { sections: courses.length, totalStudents }, courses };
}

export function assertOwnSection(instructorId, sectionId) {
  const section = db.prepare('SELECT id FROM course_sections WHERE id = ? AND instructor_id = ?').get(sectionId, instructorId);
  if (!section) {
    throw httpError(403, 'SECTION_FORBIDDEN', 'You can only manage your own sections.');
  }

  return section;
}

export function getSectionStudents(instructorId, sectionId) {
  assertOwnSection(instructorId, sectionId);

  return db.prepare(`
    SELECT u.id, u.university_id AS universityId, u.name_en AS nameEn, u.name_ar AS nameAr, u.email
    FROM registrations reg
    JOIN users u ON u.id = reg.student_id
    WHERE reg.section_id = ? AND reg.status = 'registered'
    ORDER BY u.name_en
  `).all(sectionId);
}

function assertAttendanceStudentsRegistered(sectionId, records) {
  const registeredStudentIds = new Set(db.prepare(`
    SELECT student_id AS studentId
    FROM registrations
    WHERE section_id = ? AND status = 'registered'
  `).all(sectionId).map((registration) => registration.studentId));

  const invalidStudentIds = records
    .map((record) => record.studentId)
    .filter((studentId) => !registeredStudentIds.has(studentId));

  if (invalidStudentIds.length > 0) {
    throw httpError(403, 'STUDENT_NOT_REGISTERED', 'Attendance can only be submitted for students registered in this section.');
  }
}

export function submitAttendance(instructorId, payload) {
  if (!Array.isArray(payload.records) || payload.records.length === 0) {
    throw httpError(400, 'VALIDATION_ERROR', 'records must include at least one attendance record.');
  }

  assertOwnSection(instructorId, payload.sectionId);
  assertAttendanceStudentsRegistered(payload.sectionId, payload.records);

  const upsert = db.prepare(`
    INSERT INTO attendance (section_id, student_id, date, status, updated_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(section_id, student_id, date)
    DO UPDATE SET status = excluded.status, updated_at = CURRENT_TIMESTAMP
  `);

  const tx = db.transaction(() => {
    payload.records.forEach((record) => {
      upsert.run(payload.sectionId, record.studentId, payload.date, record.status);
    });
  });
  tx();

  return { ok: true };
}

export function createAnnouncement(instructorId, payload) {
  const course = db.prepare(`
    SELECT c.id FROM courses c
    JOIN course_sections cs ON cs.course_id = c.id
    WHERE c.id = ? AND cs.instructor_id = ?
  `).get(payload.courseId, instructorId);
  if (!course) {
    throw httpError(403, 'COURSE_FORBIDDEN', 'You can only announce for your own courses.');
  }

  const id = db.prepare(`
    INSERT INTO announcements (created_by, course_id, target_role, title, body, publish_date, status)
    VALUES (?, ?, 'student', ?, ?, ?, 'published')
  `).run(instructorId, payload.courseId, payload.title, payload.body, payload.publishDate).lastInsertRowid;

  return { id };
}

export function createEvent(instructorId, payload) {
  const section = db.prepare('SELECT course_id AS courseId FROM course_sections WHERE id = ? AND instructor_id = ?').get(payload.sectionId, instructorId);
  if (!section) {
    throw httpError(403, 'SECTION_FORBIDDEN', 'You can only create events for your own sections.');
  }

  const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(payload.roomId);
  if (!room) {
    throw httpError(404, 'ROOM_NOT_FOUND', 'Room not found.');
  }

  if (payload.durationMinutes <= 0) {
    throw httpError(400, 'VALIDATION_ERROR', 'durationMinutes must be greater than 0.');
  }

  const id = db.prepare(`
    INSERT INTO events (created_by, course_id, room_id, title, type, event_date, start_time, duration_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(instructorId, section.courseId, payload.roomId, payload.title, payload.type, payload.eventDate, payload.startTime, payload.durationMinutes).lastInsertRowid;

  return { id };
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60) + minutes;
}

function dateToSectionDay(date) {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][day];
}

function timeRangesOverlap(existingStartTime, existingEndTime, requestedStart, requestedEnd) {
  const existingStart = timeToMinutes(existingStartTime);
  const existingEnd = typeof existingEndTime === 'number' ? existingStart + existingEndTime : timeToMinutes(existingEndTime);
  return existingStart < requestedEnd && requestedStart < existingEnd;
}

export function getRoomAvailability({ date, startTime, durationMinutes } = {}) {
  const rooms = db.prepare('SELECT id, name, capacity, type, equipment_json AS equipmentJson, status FROM rooms ORDER BY name').all();
  if (!date || !startTime || !durationMinutes) {
    return rooms;
  }

  const requestedStart = timeToMinutes(startTime);
  const requestedEnd = requestedStart + durationMinutes;
  const overlappingEvents = db.prepare(`
    SELECT room_id AS roomId, start_time AS startTime, duration_minutes AS durationMinutes
    FROM events
    WHERE event_date = ? AND room_id IS NOT NULL
  `).all(date);

  const overlappingSections = db.prepare(`
    SELECT room_id AS roomId, start_time AS startTime, end_time AS endTime
    FROM course_sections
    WHERE day = ? AND room_id IS NOT NULL
  `).all(dateToSectionDay(date));

  const occupiedRoomIds = new Set([
    ...overlappingEvents
      .filter((event) => timeRangesOverlap(event.startTime, event.durationMinutes, requestedStart, requestedEnd))
      .map((event) => event.roomId),
    ...overlappingSections
      .filter((section) => timeRangesOverlap(section.startTime, section.endTime, requestedStart, requestedEnd))
      .map((section) => section.roomId),
  ]);

  return rooms.map((room) => ({
    ...room,
    isOccupied: room.status !== 'available' || occupiedRoomIds.has(room.id),
  }));
}

export function createResource(instructorId, payload) {
  assertOwnSection(instructorId, payload.sectionId);

  const fileName = path.basename(payload.fileName);
  if (fileName !== payload.fileName || fileName === '.' || fileName === '..' || !safeFileNamePattern.test(fileName)) {
    throw httpError(400, 'INVALID_FILE_NAME', 'File name is invalid.');
  }

  const id = db.prepare(`
    INSERT INTO resources (instructor_id, section_id, title, type, file_name, file_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(instructorId, payload.sectionId, payload.title, payload.type, fileName, `/uploads/${fileName}`).lastInsertRowid;

  return { id };
}

export function getInstructorResources(instructorId) {
  return db.prepare(`
    SELECT res.id, res.section_id AS sectionId, res.title, res.type, res.file_name AS fileName, res.file_path AS filePath,
           res.uploaded_at AS uploadedAt, c.code, c.name_en AS courseName, cs.section
    FROM resources res
    JOIN course_sections cs ON cs.id = res.section_id
    JOIN courses c ON c.id = cs.course_id
    WHERE res.instructor_id = ?
    ORDER BY res.uploaded_at DESC
  `).all(instructorId);
}
