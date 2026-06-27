import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../utils/httpError.js';
import { requireEnum, requireInteger, requireIsoDate, requireString, requireTime } from '../utils/validation.js';
import {
  createAnnouncement,
  createEvent,
  createResource,
  getInstructorCourses,
  getInstructorDashboard,
  getInstructorResources,
  getRoomAvailability,
  getSectionStudents,
  submitAttendance,
} from '../services/instructor.service.js';

export const instructorRouter = Router();

function requirePositiveInteger(value, fieldName) {
  const integer = requireInteger(value, fieldName);
  if (integer <= 0) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be greater than 0.`);
  }
  return integer;
}

function parseAttendanceRecords(records) {
  if (!Array.isArray(records) || records.length === 0) {
    throw httpError(400, 'VALIDATION_ERROR', 'records must include at least one attendance record.');
  }

  return records.map((record, index) => ({
    studentId: requireInteger(record?.studentId, `records[${index}].studentId`),
    status: requireEnum(record?.status, `records[${index}].status`, ['present', 'absent', 'excused']),
  }));
}

instructorRouter.get('/dashboard', (req, res) => res.json(getInstructorDashboard(req.user.id)));
instructorRouter.get('/courses', (req, res) => res.json({ courses: getInstructorCourses(req.user.id) }));
instructorRouter.get('/sections/:id/students', (req, res) => {
  const sectionId = requireInteger(req.params.id, 'id');
  res.json({ students: getSectionStudents(req.user.id, sectionId) });
});

instructorRouter.post('/attendance', asyncHandler(async (req, res) => {
  const payload = {
    sectionId: requireInteger(req.body.sectionId, 'sectionId'),
    date: requireIsoDate(req.body.date, 'date'),
    records: parseAttendanceRecords(req.body.records),
  };
  res.json(submitAttendance(req.user.id, payload));
}));

instructorRouter.post('/announcements', asyncHandler(async (req, res) => {
  const payload = {
    courseId: requireInteger(req.body.courseId, 'courseId'),
    title: requireString(req.body.title, 'title', { max: 255 }),
    body: requireString(req.body.body, 'body', { max: 2000 }),
    publishDate: requireIsoDate(req.body.publishDate, 'publishDate'),
  };
  res.status(201).json(createAnnouncement(req.user.id, payload));
}));

instructorRouter.post('/events', asyncHandler(async (req, res) => {
  const payload = {
    sectionId: requireInteger(req.body.sectionId, 'sectionId'),
    roomId: requireInteger(req.body.roomId, 'roomId'),
    title: requireString(req.body.title, 'title', { max: 255 }),
    type: requireEnum(req.body.type, 'type', ['exam', 'project', 'office', 'lecture', 'other']),
    eventDate: requireIsoDate(req.body.eventDate, 'eventDate'),
    startTime: requireTime(req.body.startTime, 'startTime'),
    durationMinutes: requirePositiveInteger(req.body.durationMinutes, 'durationMinutes'),
  };
  res.status(201).json(createEvent(req.user.id, payload));
}));

instructorRouter.get('/rooms/availability', (req, res) => {
  const hasQuery = req.query.date || req.query.startTime || req.query.durationMinutes;
  if (!hasQuery) {
    res.json({ rooms: getRoomAvailability() });
    return;
  }

  res.json({
    rooms: getRoomAvailability({
      date: requireIsoDate(req.query.date, 'date'),
      startTime: requireTime(req.query.startTime, 'startTime'),
      durationMinutes: requirePositiveInteger(req.query.durationMinutes, 'durationMinutes'),
    }),
  });
});

instructorRouter.post('/resources', asyncHandler(async (req, res) => {
  const payload = {
    sectionId: requireInteger(req.body.sectionId, 'sectionId'),
    title: requireString(req.body.title, 'title', { max: 255 }),
    type: requireEnum(req.body.type, 'type', ['lecture', 'assignment', 'solution', 'reading', 'other']),
    fileName: requireString(req.body.fileName, 'fileName', { max: 255 }),
  };
  res.status(201).json(createResource(req.user.id, payload));
}));

instructorRouter.get('/resources', (req, res) => res.json({ resources: getInstructorResources(req.user.id) }));
