import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { db, resetDatabase, transaction } from '../db/database.js';
import { HttpError } from '../utils/httpError.js';
import { requireEmail } from '../utils/validation.js';
import {
  createAnnouncement,
  createCourse,
  createEvent,
  createResource,
  createRoom,
  createSection,
  createUser,
  generateSchedule,
  getAdminDashboard,
  listAnnouncements,
  listAuditLogs,
  listCourses,
  listEvents,
  listRegistrations,
  listResources,
  listRooms,
  listSections,
  listUsers,
  updateAnnouncement,
  updateCourse,
  updateEvent,
  updateRegistration,
  updateResource,
  updateRoom,
  updateSection,
  updateUser,
} from '../services/admin.service.js';
import { adminRouter } from '../routes/admin.routes.js';

resetDatabase({ force: true });

const passwordHash = bcrypt.hashSync('password123', 4);

function insertUser(user) {
  return db.prepare(`
    INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, active)
    VALUES (@universityId, @nameEn, @nameAr, @email, @passwordHash, @role, @department, @active)
  `).run({ ...user, passwordHash, active: user.active ? 1 : 0 }).lastInsertRowid;
}

function seedFixture() {
  transaction(() => {
    const adminId = insertUser({ universityId: 'ADM-T', nameEn: 'Admin', nameAr: 'مدير', email: 'admin-test@lu.edu.lb', role: 'admin', department: 'cs', active: true });
    const instructorId = insertUser({ universityId: 'INS-T', nameEn: 'Instructor', nameAr: 'مدرس', email: 'instructor-test@lu.edu.lb', role: 'instructor', department: 'cs', active: true });
    const studentId = insertUser({ universityId: 'STU-T', nameEn: 'Student', nameAr: 'طالب', email: 'student-test@lu.edu.lb', role: 'student', department: 'cs', active: true });
    const courseId = createCourse(adminId, { code: 'TST100', nameEn: 'Testing', nameAr: 'اختبار', credits: 3, department: 'cs', roomTypeRequired: 'lecture' }).id;
    const roomId = createRoom(adminId, { name: 'T100', capacity: 30, type: 'lecture', equipment: ['projector'], status: 'available' }).id;
    const sectionId = createSection(adminId, { courseId, section: 'A', instructorId, roomId, capacity: 25, semester: 'Fall 2026', day: 'mon', startTime: '08:00', endTime: '09:00' }).id;
    const registrationId = db.prepare('INSERT INTO registrations (student_id, section_id, status) VALUES (?, ?, ?)').run(studentId, sectionId, 'registered').lastInsertRowid;
    const announcementId = createAnnouncement(adminId, { courseId, targetRole: 'student', title: 'Hello', body: 'Body', publishDate: '2026-06-26', status: 'published' }).id;
    const eventId = createEvent(adminId, { courseId, roomId, title: 'Exam', type: 'exam', eventDate: '2026-06-30', startTime: '10:00', durationMinutes: 90 }).id;
    const resourceId = createResource(adminId, { instructorId, sectionId, title: 'Slides', type: 'lecture', fileName: 'slides.pdf' }).id;
    return { adminId, instructorId, studentId, courseId, roomId, sectionId, registrationId, announcementId, eventId, resourceId };
  });

  return {
    adminId: db.prepare("SELECT id FROM users WHERE role = 'admin'").get().id,
    courseId: db.prepare("SELECT id FROM courses WHERE code = 'TST100'").get().id,
    roomId: db.prepare("SELECT id FROM rooms WHERE name = 'T100'").get().id,
    sectionId: db.prepare("SELECT id FROM course_sections WHERE section = 'A'").get().id,
    registrationId: db.prepare('SELECT id FROM registrations').get().id,
    announcementId: db.prepare("SELECT id FROM announcements WHERE title = 'Hello'").get().id,
    eventId: db.prepare("SELECT id FROM events WHERE title = 'Exam'").get().id,
    resourceId: db.prepare("SELECT id FROM resources WHERE title = 'Slides'").get().id,
  };
}

const fixture = seedFixture();

assert.ok(getAdminDashboard().stats.users >= 3, 'dashboard includes user stats');
assert.ok(listUsers().some((user) => user.email === 'student-test@lu.edu.lb'), 'users can be listed');
const newUser = createUser(fixture.adminId, { universityId: 'STU-NEW', nameEn: 'New Student', nameAr: 'طالب جديد', email: 'new-student@lu.edu.lb', role: 'student', department: 'cs', active: true });
assert.equal(typeof newUser.temporaryPassword, 'string', 'created users receive a returned temporary password');
assert.notEqual(newUser.temporaryPassword, 'password123', 'created users do not receive the seeded demo password');
assert.ok(newUser.temporaryPassword.length >= 16, 'created user temporary password is high entropy length');
assert.ok(bcrypt.compareSync(newUser.temporaryPassword, db.prepare('SELECT password_hash AS passwordHash FROM users WHERE id = ?').get(newUser.id).passwordHash), 'created users receive a hash of returned temporary password');
assert.throws(() => requireEmail('not-an-email', 'email'), HttpError, 'invalid emails are rejected');
assert.equal(requireEmail('valid.user+demo@lu.edu.lb', 'email'), 'valid.user+demo@lu.edu.lb', 'valid emails are accepted');
assert.equal(updateUser(fixture.adminId, newUser.id, { universityId: 'STU-NEW', nameEn: 'Updated Student', nameAr: 'طالب جديد', email: 'updated-student@lu.edu.lb', role: 'student', department: 'cs', active: false }).ok, true);
assert.throws(
  () => updateUser(fixture.adminId, fixture.adminId, { universityId: 'ADM-T', nameEn: 'Admin', nameAr: 'مدير', email: 'admin-test@lu.edu.lb', role: 'student', department: 'cs', active: true }),
  HttpError,
  'current admin cannot demote themselves',
);
assert.throws(
  () => updateUser(fixture.adminId, fixture.adminId, { universityId: 'ADM-T', nameEn: 'Admin', nameAr: 'مدير', email: 'admin-test@lu.edu.lb', role: 'admin', department: 'cs', active: false }),
  HttpError,
  'current admin cannot deactivate themselves',
);
assert.ok(listCourses().length > 0 && updateCourse(fixture.adminId, fixture.courseId, { code: 'TST101', nameEn: 'Testing 2', nameAr: 'اختبار ٢', credits: 4, department: 'cs', roomTypeRequired: 'lab', active: true }).ok);
assert.ok(listRooms().length > 0 && updateRoom(fixture.adminId, fixture.roomId, { name: 'T101', capacity: 40, type: 'lab', equipment: ['computers'], status: 'maintenance' }).ok);
assert.ok(listSections().length > 0 && updateSection(fixture.adminId, fixture.sectionId, { courseId: fixture.courseId, section: 'B', instructorId: db.prepare("SELECT id FROM users WHERE role = 'instructor'").get().id, roomId: fixture.roomId, capacity: 20, semester: 'Fall 2026', day: 'tue', startTime: '09:00', endTime: '10:00' }).ok);
assert.ok(listRegistrations().length > 0 && updateRegistration(fixture.adminId, fixture.registrationId, 'dropped').ok);
assert.ok(listAnnouncements().length > 0 && updateAnnouncement(fixture.adminId, fixture.announcementId, { courseId: fixture.courseId, targetRole: 'all', title: 'Updated', body: 'Updated body', publishDate: '2026-07-01', status: 'draft' }).ok);
assert.ok(listEvents().length > 0 && updateEvent(fixture.adminId, fixture.eventId, { courseId: fixture.courseId, roomId: fixture.roomId, title: 'Updated Event', type: 'other', eventDate: '2026-07-02', startTime: '11:00', durationMinutes: 30 }).ok);
assert.ok(listResources().length > 0 && updateResource(fixture.adminId, fixture.resourceId, { instructorId: db.prepare("SELECT id FROM users WHERE role = 'instructor'").get().id, sectionId: fixture.sectionId, title: 'Updated Resource', type: 'reading', fileName: 'reading.pdf' }).ok);
assert.ok(listAuditLogs().some((log) => log.action === 'Schedule generated') === false, 'audit logs can be listed before generation');
const unscheduledCourse = createCourse(fixture.adminId, { code: 'SCH100', nameEn: 'Schedule Course', nameAr: 'جدولة', credits: 3, department: 'cs', roomTypeRequired: 'lecture' }).id;
const unscheduledRoom = createRoom(fixture.adminId, { name: 'SCH100', capacity: 60, type: 'lecture', equipment: [], status: 'available' }).id;
const unscheduledSection = createSection(fixture.adminId, {
  courseId: unscheduledCourse,
  section: 'A',
  instructorId: db.prepare("SELECT id FROM users WHERE role = 'instructor'").get().id,
  roomId: unscheduledRoom,
  capacity: 50,
  semester: 'Fall 2026',
  day: 'fri',
  startTime: '13:00',
  endTime: '14:00',
}).id;
db.prepare('UPDATE course_sections SET room_id = NULL, day = ?, start_time = ?, end_time = ? WHERE id = ?').run('fri', '13:00', '14:00', unscheduledSection);
const beforeSchedule = db.prepare('SELECT room_id AS roomId, day, start_time AS startTime, end_time AS endTime FROM course_sections WHERE id = ?').get(unscheduledSection);
const scheduleResult = generateSchedule(fixture.adminId);
const afterSchedule = db.prepare('SELECT room_id AS roomId, day, start_time AS startTime, end_time AS endTime FROM course_sections WHERE id = ?').get(unscheduledSection);
assert.equal(scheduleResult.ok, true);
assert.ok(scheduleResult.updatedSections > 0, 'schedule generation reports section updates');
assert.equal(typeof scheduleResult.skippedSections, 'number', 'schedule generation reports skipped sections');
assert.notDeepEqual(afterSchedule, beforeSchedule, 'schedule generation mutates course section schedule fields');
assert.equal(afterSchedule.roomId, unscheduledRoom, 'schedule generation assigns a sufficient matching room');
const instructorCollisions = db.prepare(`
  SELECT instructor_id AS instructorId, day, start_time AS startTime, COUNT(*) AS total
  FROM course_sections
  GROUP BY instructor_id, day, start_time
  HAVING total > 1
`).all();
assert.deepEqual(instructorCollisions, [], 'schedule generation avoids instructor time collisions');
assert.ok(listAuditLogs().some((log) => log.action === 'Schedule generated' && log.details.includes(`${scheduleResult.updatedSections} section`)), 'schedule generation is audited with update count');

const secondAdmin = createUser(fixture.adminId, { universityId: 'ADM-SECOND', nameEn: 'Second Admin', nameAr: 'مدير ثاني', email: 'second-admin@lu.edu.lb', role: 'admin', department: 'cs', active: true });
assert.equal(updateUser(fixture.adminId, secondAdmin.id, { universityId: 'ADM-SECOND', nameEn: 'Second Admin', nameAr: 'مدير ثاني', email: 'second-admin@lu.edu.lb', role: 'student', department: 'cs', active: true }).ok, true, 'non-current admin can be demoted when another active admin remains');

const routePaths = new Set(adminRouter.stack.filter((layer) => layer.route).map((layer) => `${Object.keys(layer.route.methods).sort().join(',').toUpperCase()} ${layer.route.path}`));
[
  'GET /dashboard', 'GET /users', 'POST /users', 'PATCH /users/:id', 'GET /courses', 'POST /courses', 'PATCH /courses/:id',
  'GET /rooms', 'POST /rooms', 'PATCH /rooms/:id', 'GET /sections', 'POST /sections', 'PATCH /sections/:id',
  'GET /registrations', 'PATCH /registrations/:id', 'GET /announcements', 'POST /announcements', 'PATCH /announcements/:id',
  'GET /events', 'POST /events', 'PATCH /events/:id', 'GET /resources', 'PATCH /resources/:id', 'GET /audit-logs', 'POST /schedule/generate',
].forEach((route) => assert.ok(routePaths.has(route), `missing admin route ${route}`));

console.log('Admin service and route checks passed.');
