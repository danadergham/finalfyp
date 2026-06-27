import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';

const sectionSelect = `
  SELECT
    cs.id AS sectionId,
    c.id AS courseId,
    c.code,
    c.name_en AS nameEn,
    c.name_ar AS nameAr,
    c.credits,
    cs.section,
    u.name_en AS instructorNameEn,
    u.name_ar AS instructorNameAr,
    r.name AS room,
    cs.day,
    cs.start_time AS startTime,
    cs.end_time AS endTime,
    cs.capacity
  FROM course_sections cs
  JOIN courses c ON c.id = cs.course_id
  JOIN users u ON u.id = cs.instructor_id
  LEFT JOIN rooms r ON r.id = cs.room_id
`;

function isUniqueConstraintError(err) {
  return err?.code === 'SQLITE_CONSTRAINT_UNIQUE';
}

export function getStudentDashboard(studentId) {
  const courses = getStudentCourses(studentId);
  const attendance = getStudentAttendance(studentId);
  const notifications = getStudentNotifications(studentId);

  return {
    stats: {
      activeCourses: courses.length,
      credits: courses.reduce((sum, course) => sum + course.credits, 0),
      unreadNotifications: notifications.filter((notification) => !notification.readAt).length,
    },
    courses,
    attendance,
    notifications,
  };
}

export function getStudentCourses(studentId) {
  return db.prepare(`
    ${sectionSelect}
    JOIN registrations reg ON reg.section_id = cs.id
    WHERE reg.student_id = ? AND reg.status = 'registered'
    ORDER BY c.code
  `).all(studentId);
}

export function getAvailableSections(studentId) {
  return db.prepare(`
    ${sectionSelect}
    WHERE cs.id NOT IN (
      SELECT section_id FROM registrations WHERE student_id = ? AND status = 'registered'
    )
    AND c.active = 1
    ORDER BY c.code, cs.section
  `).all(studentId);
}

export function registerStudentForSection(studentId, sectionId) {
  const register = db.transaction(() => {
    const section = db.prepare('SELECT id, capacity FROM course_sections WHERE id = ?').get(sectionId);
    if (!section) {
      throw httpError(404, 'SECTION_NOT_FOUND', 'Section not found.');
    }

    const existing = db.prepare('SELECT id, status FROM registrations WHERE student_id = ? AND section_id = ?').get(studentId, sectionId);
    if (existing?.status === 'registered') {
      throw httpError(409, 'ALREADY_REGISTERED', 'You are already registered for this section.');
    }

    const count = db.prepare('SELECT COUNT(*) AS total FROM registrations WHERE section_id = ? AND status = ?').get(sectionId, 'registered').total;
    if (count >= section.capacity) {
      throw httpError(409, 'SECTION_FULL', 'This section is already full.');
    }

    if (existing?.status === 'dropped') {
      db.prepare('UPDATE registrations SET status = ? WHERE id = ?').run('registered', existing.id);
      return;
    }

    try {
      db.prepare('INSERT INTO registrations (student_id, section_id, status) VALUES (?, ?, ?)').run(studentId, sectionId, 'registered');
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw httpError(409, 'REGISTRATION_CONFLICT', 'Registration already exists for this section.');
      }
      throw err;
    }
  });

  register();

  return { ok: true };
}

export function getStudentSchedule(studentId) {
  return getStudentCourses(studentId).sort((a, b) => `${a.day}${a.startTime}`.localeCompare(`${b.day}${b.startTime}`));
}

export function getStudentAttendance(studentId) {
  return db.prepare(`
    SELECT
      c.code,
      c.name_en AS nameEn,
      SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present,
      SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent,
      SUM(CASE WHEN a.status = 'excused' THEN 1 ELSE 0 END) AS excused,
      COUNT(a.id) AS total
    FROM registrations reg
    JOIN course_sections cs ON cs.id = reg.section_id
    JOIN courses c ON c.id = cs.course_id
    LEFT JOIN attendance a ON a.section_id = cs.id AND a.student_id = reg.student_id
    WHERE reg.student_id = ? AND reg.status = 'registered'
    GROUP BY c.id
    ORDER BY c.code
  `).all(studentId);
}

export function getStudentNotifications(studentId) {
  return db.prepare(`
    SELECT id, title, body, type, read_at AS readAt, created_at AS createdAt
    FROM notifications
    WHERE user_id = ? OR target_role IN ('student', 'all')
    ORDER BY created_at DESC
  `).all(studentId);
}

export function markNotificationRead(studentId, notificationId) {
  const result = db.prepare(`
    UPDATE notifications
    SET read_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(notificationId, studentId);

  if (result.changes === 0) {
    throw httpError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
  }
  return { ok: true };
}

export function submitFeedback(studentId, payload) {
  const registration = db.prepare('SELECT id FROM registrations WHERE student_id = ? AND section_id = ? AND status = ?').get(studentId, payload.sectionId, 'registered');
  if (!registration) {
    throw httpError(403, 'NOT_REGISTERED', 'You can only submit feedback for your registered sections.');
  }

  const existing = db.prepare('SELECT id FROM feedback WHERE student_id = ? AND section_id = ?').get(studentId, payload.sectionId);
  if (existing) {
    throw httpError(409, 'FEEDBACK_ALREADY_SUBMITTED', 'Feedback has already been submitted for this section.');
  }

  try {
    db.prepare(`
      INSERT INTO feedback (student_id, section_id, course_rating, instructor_rating, comment, anonymous)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(studentId, payload.sectionId, payload.courseRating, payload.instructorRating, payload.comment, payload.anonymous ? 1 : 0);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw httpError(409, 'FEEDBACK_ALREADY_SUBMITTED', 'Feedback has already been submitted for this section.');
    }
    throw err;
  }

  return { ok: true };
}

export function getStudentResources(studentId) {
  return db.prepare(`
    SELECT res.id, res.title, res.type, res.file_name AS fileName, res.file_path AS filePath, res.uploaded_at AS uploadedAt,
           c.code, c.name_en AS courseName
    FROM resources res
    JOIN course_sections cs ON cs.id = res.section_id
    JOIN courses c ON c.id = cs.course_id
    JOIN registrations reg ON reg.section_id = cs.id
    WHERE reg.student_id = ? AND reg.status = 'registered'
    ORDER BY res.uploaded_at DESC
  `).all(studentId);
}
