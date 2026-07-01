import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../utils/httpError.js';
import { requireBoolean, requireEmail, requireEnum, requireInteger, requireIsoDate, requireString, requireTime } from '../utils/validation.js';
import {
  createAnnouncement,
  createCourse,
  createEvent,
  createInstructor,
  createRoom,
  createSection,
  createUser,
  deleteCourse,
  deleteInstructor,
  generateSchedule,
  getAdminDashboard,
  getSentimentAnalytics,
  listAnnouncements,
  listAuditLogs,
  listCourses,
  listInstructorCourses,
  listMajorCourses,
  updateMajorCourse,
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
  updateInstructor,
  updateSection,
  updateUser,
} from '../services/admin.service.js';

export const adminRouter = Router();

function requirePositiveInteger(value, fieldName) {
  const integer = requireInteger(value, fieldName);
  if (integer <= 0) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be greater than 0.`);
  }
  return integer;
}

function optionalInteger(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return requireInteger(value, fieldName);
}

function parseUserPayload(body) {
  return {
    universityId: requireString(body.universityId, 'universityId', { max: 50 }),
    nameEn: requireString(body.nameEn, 'nameEn', { max: 255 }),
    nameAr: requireString(body.nameAr, 'nameAr', { max: 255 }),
    email: requireEmail(body.email, 'email'),
    role: requireEnum(body.role, 'role', ['student', 'instructor', 'admin']),
    department: requireString(body.department, 'department', { max: 150 }),
    active: body.active === undefined ? true : requireBoolean(body.active, 'active'),
  };
}

function parseInstructorPayload(body) {
  return {
    nameEn: requireString(body.nameEn, 'nameEn', { max: 255 }),
    nameAr: requireString(body.nameAr, 'nameAr', { max: 255 }),
    email: requireEmail(body.email, 'email'),
    department: requireString(body.department, 'department', { max: 150 }),
    title: requireEnum(body.title, 'title', ['doctor', 'instructor']),
  };
}

function parseInstructorUpdatePayload(body) {
  return {
    nameEn: requireString(body.nameEn, 'nameEn', { max: 255 }),
    nameAr: requireString(body.nameAr, 'nameAr', { max: 255 }),
    email: requireEmail(body.email, 'email'),
    department: requireString(body.department, 'department', { max: 150 }),
  };
}

function parseCoursePayload(body) {
  return {
    code: requireString(body.code, 'code', { max: 30 }),
    nameEn: requireString(body.nameEn, 'nameEn', { max: 255 }),
    nameAr: requireString(body.nameAr, 'nameAr', { max: 255 }),
    credits: requirePositiveInteger(body.credits, 'credits'),
    semester: body.semester ? requireInteger(body.semester, 'semester') : 1,
    courseType: body.courseType ? requireEnum(body.courseType, 'courseType', ['Major', 'Elective', 'General']) : 'Major',
    sessionsPerWeek: body.sessionsPerWeek ? requireInteger(body.sessionsPerWeek, 'sessionsPerWeek') : 0,
    department: requireString(body.department, 'department', { max: 50 }),
    roomTypeRequired: requireEnum(body.roomTypeRequired, 'roomTypeRequired', ['lecture', 'lab', 'studio']),
    active: body.active === undefined ? true : requireBoolean(body.active, 'active'),
  };
}

function parseRoomPayload(body) {
  return {
    name: requireString(body.name, 'name', { max: 50 }),
    capacity: requirePositiveInteger(body.capacity, 'capacity'),
    type: requireEnum(body.type, 'type', ['lecture', 'lab', 'studio']),
    equipment: Array.isArray(body.equipment) ? body.equipment.map(String) : [],
    status: requireEnum(body.status, 'status', ['available', 'unavailable']),
  };
}

function parseSectionPayload(body) {
  return {
    courseId: requireInteger(body.courseId, 'courseId'),
    section: requireString(body.section, 'section', { max: 10 }),
    instructorId: requireInteger(body.instructorId, 'instructorId'),
    roomId: optionalInteger(body.roomId, 'roomId'),
    capacity: requirePositiveInteger(body.capacity, 'capacity'),
    semester: requireString(body.semester, 'semester', { max: 50 }),
    day: requireEnum(body.day, 'day', ['mon', 'tue', 'wed', 'thu', 'fri']),
    startTime: requireTime(body.startTime, 'startTime'),
    endTime: requireTime(body.endTime, 'endTime'),
  };
}

function parseAnnouncementPayload(body) {
  return {
    courseId: optionalInteger(body.courseId, 'courseId'),
    targetRole: requireEnum(body.targetRole, 'targetRole', ['student', 'instructor', 'admin', 'all']),
    title: requireString(body.title, 'title', { max: 255 }),
    body: requireString(body.body, 'body', { max: 2000 }),
    publishDate: requireIsoDate(body.publishDate, 'publishDate'),
    status: requireEnum(body.status, 'status', ['published', 'scheduled', 'draft']),
  };
}

function parseEventPayload(body) {
  return {
    courseId: optionalInteger(body.courseId, 'courseId'),
    roomId: optionalInteger(body.roomId, 'roomId'),
    title: requireString(body.title, 'title', { max: 255 }),
    type: requireEnum(body.type, 'type', ['exam', 'project', 'office', 'lecture', 'other']),
    eventDate: requireIsoDate(body.eventDate, 'eventDate'),
    startTime: requireTime(body.startTime, 'startTime'),
    durationMinutes: requirePositiveInteger(body.durationMinutes, 'durationMinutes'),
  };
}

function parseResourcePayload(body) {
  return {
    instructorId: requireInteger(body.instructorId, 'instructorId'),
    sectionId: requireInteger(body.sectionId, 'sectionId'),
    title: requireString(body.title, 'title', { max: 255 }),
    type: requireEnum(body.type, 'type', ['lecture', 'assignment', 'solution', 'reading', 'other']),
    fileName: requireString(body.fileName, 'fileName', { max: 255 }),
  };
}

adminRouter.get('/dashboard', (_req, res) => res.json(getAdminDashboard()));
adminRouter.get('/sentiment', (_req, res) => res.json(getSentimentAnalytics()));
adminRouter.get('/users', (_req, res) => res.json({ users: listUsers() }));
adminRouter.post('/users', asyncHandler(async (req, res) => res.status(201).json(createUser(req.user.id, parseUserPayload(req.body)))));
adminRouter.patch('/users/:id', asyncHandler(async (req, res) => res.json(updateUser(req.user.id, requireInteger(req.params.id, 'id'), parseUserPayload(req.body)))));
adminRouter.post('/instructors', asyncHandler(async (req, res) => res.status(201).json(await createInstructor(req.user.id, parseInstructorPayload(req.body)))));
adminRouter.delete('/instructors/:id', asyncHandler(async (req, res) => res.json(deleteInstructor(req.user.id, requireInteger(req.params.id, 'id')))));
adminRouter.patch('/instructors/:id', asyncHandler(async (req, res) => res.json(await updateInstructor(req.user.id, requireInteger(req.params.id, 'id'), parseInstructorUpdatePayload(req.body)))));

adminRouter.get('/courses', (_req, res) => res.json({ courses: listCourses() }));
adminRouter.get('/instructor-courses', (_req, res) => res.json({ instructorCourses: listInstructorCourses() }));
adminRouter.get('/major-courses', (_req, res) => res.json({ majorCourses: listMajorCourses() }));
adminRouter.patch('/major-courses/:id', asyncHandler(async (req, res) => {
  const payload = parseCoursePayload(req.body);
  if (Array.isArray(req.body.instructorIds)) {
    payload.instructorIds = req.body.instructorIds.map((value) => requireInteger(value, 'instructorIds[]'));
  }
  res.json(updateMajorCourse(req.user.id, requireInteger(req.params.id, 'id'), payload));
}));
adminRouter.post('/courses', asyncHandler(async (req, res) => {
  const payload = parseCoursePayload(req.body);
  if (Array.isArray(req.body.instructorIds)) {
    payload.instructorIds = req.body.instructorIds.map((value) => requireInteger(value, 'instructorIds[]'));
  }
  res.status(201).json(createCourse(req.user.id, payload));
}));
adminRouter.patch('/courses/:id', asyncHandler(async (req, res) => res.json(updateCourse(req.user.id, requireInteger(req.params.id, 'id'), parseCoursePayload(req.body)))));
adminRouter.delete('/courses/:id', asyncHandler(async (req, res) => res.json(deleteCourse(req.user.id, requireInteger(req.params.id, 'id')))));

adminRouter.get('/rooms', (_req, res) => res.json({ rooms: listRooms() }));
adminRouter.post('/rooms', asyncHandler(async (req, res) => res.status(201).json(createRoom(req.user.id, parseRoomPayload(req.body)))));
adminRouter.patch('/rooms/:id', asyncHandler(async (req, res) => res.json(updateRoom(req.user.id, requireInteger(req.params.id, 'id'), parseRoomPayload(req.body)))));

adminRouter.get('/sections', (_req, res) => res.json({ sections: listSections() }));
adminRouter.post('/sections', asyncHandler(async (req, res) => res.status(201).json(createSection(req.user.id, parseSectionPayload(req.body)))));
adminRouter.patch('/sections/:id', asyncHandler(async (req, res) => res.json(updateSection(req.user.id, requireInteger(req.params.id, 'id'), parseSectionPayload(req.body)))));

adminRouter.get('/registrations', (_req, res) => res.json({ registrations: listRegistrations() }));
adminRouter.patch('/registrations/:id', asyncHandler(async (req, res) => {
  const status = requireEnum(req.body.status, 'status', ['registered', 'dropped']);
  res.json(updateRegistration(req.user.id, requireInteger(req.params.id, 'id'), status));
}));

adminRouter.get('/announcements', (_req, res) => res.json({ announcements: listAnnouncements() }));
adminRouter.post('/announcements', asyncHandler(async (req, res) => res.status(201).json(createAnnouncement(req.user.id, parseAnnouncementPayload(req.body)))));
adminRouter.patch('/announcements/:id', asyncHandler(async (req, res) => res.json(updateAnnouncement(req.user.id, requireInteger(req.params.id, 'id'), parseAnnouncementPayload(req.body)))));

adminRouter.get('/events', (_req, res) => res.json({ events: listEvents() }));
adminRouter.post('/events', asyncHandler(async (req, res) => res.status(201).json(createEvent(req.user.id, parseEventPayload(req.body)))));
adminRouter.patch('/events/:id', asyncHandler(async (req, res) => res.json(updateEvent(req.user.id, requireInteger(req.params.id, 'id'), parseEventPayload(req.body)))));

adminRouter.get('/resources', (_req, res) => res.json({ resources: listResources() }));
adminRouter.patch('/resources/:id', asyncHandler(async (req, res) => res.json(updateResource(req.user.id, requireInteger(req.params.id, 'id'), parseResourcePayload(req.body)))));

adminRouter.get('/audit-logs', (_req, res) => res.json({ auditLogs: listAuditLogs() }));
adminRouter.post('/schedule/generate', (req, res) => res.json(generateSchedule(req.user.id)));
