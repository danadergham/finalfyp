# LU Scheduler Backend and Database Design

Date: 2026-06-26

## Goal

Convert the current mostly static LU Scheduler frontend into a local, demo-ready full-stack system by Monday. The frontend will remain plain HTML, while a Node.js/Express backend will serve the pages, enforce role separation, and persist demo data in SQLite.

## Current Project Context

- The existing frontend is mostly standalone HTML/JavaScript pages:
  - `app/login.html`
  - `app/index.html` for the student dashboard
  - `app/instructor.html`
  - `app/admin.html`
- There is also a React/Vite scaffold under `app/src`, but the agreed direction is to keep the frontend as HTML.
- Current data is hardcoded in page scripts and does not persist reliably.
- Login is simulated and does not protect role-specific pages or APIs.
- The Monday target is a local laptop demo, not hosted production deployment.

## Selected Approach

Use **Node.js + Express + SQLite** with a cleaned project structure.

This option is preferred because it is fast enough for the Monday deadline, supports real persistence, keeps the current HTML frontend, and provides a clear security boundary between student, instructor, and administrator features.

## Project Structure

```text
app/
  package.json
  public/
    login.html
    student/
      index.html
    instructor/
      index.html
    admin/
      index.html
    assets/
  server/
    app.js
    config/
    db/
      database.js
      schema.sql
      seed.js
    middleware/
      auth.js
      requireRole.js
      errorHandler.js
    routes/
      auth.routes.js
      student.routes.js
      instructor.routes.js
      admin.routes.js
    services/
      auth.service.js
      student.service.js
      instructor.service.js
      admin.service.js
```

The current HTML pages will move as follows:

```text
app/login.html       -> app/public/login.html
app/index.html       -> app/public/student/index.html
app/instructor.html  -> app/public/instructor/index.html
app/admin.html       -> app/public/admin/index.html
```

## Backend Architecture

Express will serve both role-protected HTML pages and JSON APIs. Shared assets can remain public, but role pages will be sent through explicit Express routes so the backend can check the current session before returning the page.

API groups:

```text
/api/auth/*
/api/student/*
/api/instructor/*
/api/admin/*
```

Role boundaries:

- Student APIs require role `student`.
- Instructor APIs require role `instructor`.
- Admin APIs require role `admin`.
- Unauthenticated requests return `401`.
- Wrong-role requests return `403`.
- Direct visits to role pages will be protected through session checks and redirects.

## Authentication

The local demo will use seeded users with one shared demo password:

```text
student@lu.edu.lb / password123
instructor@lu.edu.lb / password123
admin@lu.edu.lb / password123
```

Even for the demo, passwords will be stored as hashes in SQLite. The login flow is:

1. User submits email and password from `login.html`.
2. Frontend calls `POST /api/auth/login`.
3. Backend verifies credentials and active user status.
4. Backend creates a server-side session and sends an HTTP-only session cookie.
5. Frontend redirects based on returned role:
   - `student` -> `/student/`
   - `instructor` -> `/instructor/`
   - `admin` -> `/admin/`

Auth endpoints:

```text
POST /api/auth/login
GET  /api/auth/me
POST /api/auth/logout
```

## Database Model

SQLite will persist the core demo data.

### `users`

- `id`
- `university_id`
- `name_en`
- `name_ar`
- `email`
- `password_hash`
- `role`: `student`, `instructor`, `admin`
- `department`
- `active`

### `courses`

- `id`
- `code`
- `name_en`
- `name_ar`
- `credits`
- `department`
- `room_type_required`
- `active`

### `rooms`

- `id`
- `name`
- `capacity`
- `type`
- `equipment_json`
- `status`

### `course_sections`

- `id`
- `course_id`
- `section`
- `instructor_id`
- `room_id`
- `capacity`
- `semester`
- `day`
- `start_time`
- `end_time`

### `registrations`

- `id`
- `student_id`
- `section_id`
- `status`

### `attendance`

- `id`
- `section_id`
- `student_id`
- `date`
- `status`: `present`, `absent`, `excused`

### `feedback`

- `id`
- `student_id`
- `section_id`
- `course_rating`
- `instructor_rating`
- `comment`
- `anonymous`
- `created_at`

### `announcements`

- `id`
- `created_by`
- `course_id` nullable
- `target_role` nullable, using `student`, `instructor`, `admin`, or `all`
- `title`
- `body`
- `publish_date`
- `status`

### `events`

- `id`
- `created_by`
- `course_id`
- `room_id`
- `title`
- `type`
- `event_date`
- `start_time`
- `duration_minutes`

### `notifications`

- `id`
- `user_id` nullable
- `target_role` nullable
- `title`
- `body`
- `type`
- `read_at`
- `created_at`

### `resources`

- `id`
- `instructor_id`
- `section_id`
- `title`
- `type`
- `file_name`
- `file_path`
- `uploaded_at`

### `audit_logs`

- `id`
- `user_id`
- `action`
- `details`
- `created_at`

Seed data will include realistic users, courses, sections, rooms, students, instructors, registrations, announcements, events, resource metadata, attendance, feedback, notifications, and audit logs.

## API Contract

### Auth endpoints

```text
POST /api/auth/login
GET  /api/auth/me
POST /api/auth/logout
```

### Student endpoints

```text
GET  /api/student/dashboard
GET  /api/student/courses
GET  /api/student/available-sections
POST /api/student/registrations
GET  /api/student/schedule
GET  /api/student/attendance
GET  /api/student/notifications
PATCH /api/student/notifications/:id/read
POST /api/student/feedback
GET  /api/student/resources
```

Student constraints:

- A student can only access their own dashboard, registrations, schedule, attendance, feedback, and resources.
- Course registration validates capacity and duplicate registrations.
- Feedback is only accepted for sections the student is registered in.

### Instructor endpoints

```text
GET  /api/instructor/dashboard
GET  /api/instructor/courses
GET  /api/instructor/sections/:id/students
POST /api/instructor/attendance
POST /api/instructor/announcements
POST /api/instructor/events
GET  /api/instructor/rooms/availability
POST /api/instructor/resources
GET  /api/instructor/resources
```

Instructor constraints:

- An instructor can only manage their own sections.
- Attendance submissions must reference a section taught by the current instructor.
- Announcements, events, and resources are scoped to the instructor's courses/sections.

### Admin endpoints

```text
GET  /api/admin/dashboard
GET  /api/admin/users
POST /api/admin/users
PATCH /api/admin/users/:id
GET  /api/admin/courses
POST /api/admin/courses
PATCH /api/admin/courses/:id
GET  /api/admin/rooms
POST /api/admin/rooms
PATCH /api/admin/rooms/:id
GET  /api/admin/sections
POST /api/admin/sections
PATCH /api/admin/sections/:id
GET  /api/admin/registrations
PATCH /api/admin/registrations/:id
GET  /api/admin/announcements
POST /api/admin/announcements
PATCH /api/admin/announcements/:id
GET  /api/admin/events
POST /api/admin/events
PATCH /api/admin/events/:id
GET  /api/admin/resources
PATCH /api/admin/resources/:id
GET  /api/admin/audit-logs
POST /api/admin/schedule/generate
```

Admin constraints:

- Admin can view and manage all demo data.
- Admin actions should create audit log entries.
- Schedule generation can be demo-level: it may create/update section schedules using simple room and instructor availability checks.

## Frontend Integration

The pages will use `fetch()` against the backend APIs.

Examples:

```js
fetch('/api/student/dashboard')
fetch('/api/instructor/dashboard')
fetch('/api/admin/dashboard')
```

Frontend priority order:

1. Login, logout, and current-session check.
2. Student dashboard, courses, registration, schedule, attendance, feedback.
3. Instructor dashboard, course students, attendance, announcements, events, resources.
4. Admin users, courses, rooms, sections, registrations, announcements, audit logs.
5. Nice-to-have admin analytics, sentiment, and advanced schedule-generation visuals.

Because the deadline is close, high-value demo flows will be connected first. Lower-value visual widgets may remain seeded/static if they are not central to the presentation.

## Error Handling

Backend errors will use consistent JSON:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have access to this resource."
  }
}
```

Frontend behavior:

- `401` redirects to `/login.html`.
- `403` shows access denied or redirects to the user's correct role page.
- Validation errors show user-friendly messages.
- Server errors show a generic message without exposing stack traces.

## Security Requirements

- Store passwords as hashes.
- Use backend role checks for every protected API.
- Keep student, instructor, and admin endpoints separate.
- Validate inputs before database writes.
- Avoid directly rendering backend-provided user content with `innerHTML`.
- Escape user-provided strings before any unavoidable HTML insertion.
- For Monday, store resource metadata first; if real file upload is added later, restrict extensions and file size.
- Do not introduce secrets or environment-specific credentials into the repository.

## Validation Plan

Automated or command-level checks:

```text
npm run lint
npm run check:static
npm run db:reset
npm start
```

Manual smoke checks:

- Login as `student@lu.edu.lb`.
- Login as `instructor@lu.edu.lb`.
- Login as `admin@lu.edu.lb`.
- Confirm unauthenticated protected API calls return `401`.
- Confirm wrong-role protected API calls return `403`.
- Confirm student course registration persists after refresh.
- Confirm instructor attendance submission persists after refresh.
- Confirm admin CRUD changes persist after refresh.

## Monday Delivery Scope

### Must-have

- Clean role-based file structure.
- Express server serving the HTML pages.
- SQLite schema and seed data.
- Seeded demo users and documented credentials.
- `/api/auth`, `/api/student`, `/api/instructor`, and `/api/admin` route groups.
- Backend role guards.
- Student dashboard, registered courses, course registration, schedule, attendance summary, and feedback submission.
- Instructor dashboard, course/student list, attendance submission, announcements, events, and resource metadata.
- Admin dashboard, user/course/room/section management, registrations, announcements, events, resources, audit logs, and basic schedule-generation endpoint.

### Nice-to-have

- More admin analytics connected to database data.
- Sentiment-analysis simulation from feedback.
- Real file upload storage instead of metadata-only resources.
- More polished inline error messages.
- Automated API test coverage.

## Explicit Tradeoff

The implementation should prioritize working role separation, persistence, and demo flows over a perfect frontend refactor. The frontend remains HTML, and only the data paths needed for a convincing Monday demo must be fully connected.
