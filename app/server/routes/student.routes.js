import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireBoolean, requireInteger, requireRating, requireString } from '../utils/validation.js';
import {
  getAvailableSections,
  getStudentAttendance,
  getStudentCourses,
  getStudentDashboard,
  getStudentNotifications,
  getStudentResources,
  getStudentSchedule,
  markNotificationRead,
  registerStudentForSection,
  submitFeedback,
} from '../services/student.service.js';

export const studentRouter = Router();

studentRouter.get('/dashboard', (req, res) => res.json(getStudentDashboard(req.user.id)));
studentRouter.get('/courses', (req, res) => res.json({ courses: getStudentCourses(req.user.id) }));
studentRouter.get('/available-sections', (req, res) => res.json({ sections: getAvailableSections(req.user.id) }));
studentRouter.post('/registrations', asyncHandler(async (req, res) => {
  const sectionId = requireInteger(req.body.sectionId, 'sectionId');
  res.status(201).json(registerStudentForSection(req.user.id, sectionId));
}));
studentRouter.get('/schedule', (req, res) => res.json({ schedule: getStudentSchedule(req.user.id) }));
studentRouter.get('/attendance', (req, res) => res.json({ attendance: getStudentAttendance(req.user.id) }));
studentRouter.get('/notifications', (req, res) => res.json({ notifications: getStudentNotifications(req.user.id) }));
studentRouter.patch('/notifications/:id/read', (req, res) => {
  const id = requireInteger(req.params.id, 'id');
  res.json(markNotificationRead(req.user.id, id));
});
studentRouter.post('/feedback', asyncHandler(async (req, res) => {
  const payload = {
    sectionId: requireInteger(req.body.sectionId, 'sectionId'),
    courseRating: requireRating(req.body.courseRating, 'courseRating'),
    instructorRating: requireRating(req.body.instructorRating, 'instructorRating'),
    comment: requireString(req.body.comment, 'comment', { min: 20, max: 1000 }),
    anonymous: requireBoolean(req.body.anonymous, 'anonymous'),
  };
  res.status(201).json(submitFeedback(req.user.id, payload));
}));
studentRouter.get('/resources', (req, res) => res.json({ resources: getStudentResources(req.user.id) }));
