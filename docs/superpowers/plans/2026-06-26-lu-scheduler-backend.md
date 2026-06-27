# LU Scheduler Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local demo-ready Node.js/Express/SQLite backend for the HTML LU Scheduler frontend with protected student, instructor, and admin API groups.

**Architecture:** Express serves role-protected HTML pages from `app/public` and JSON APIs from `app/server/routes`. SQLite stores seeded demo users, courses, rooms, sections, registrations, attendance, feedback, announcements, events, resources, notifications, and audit logs. Server-side sessions enforce authentication and role-based access for `/api/student`, `/api/instructor`, and `/api/admin`.

**Tech Stack:** Node.js, Express, SQLite (`better-sqlite3`), `bcryptjs`, `express-session`, HTML/CSS/vanilla JavaScript.

**User Constraint:** Do not create git commits. Work only on the current branch.

---

## File Structure Map

### Existing files to move or modify

- Move `app/login.html` -> `app/public/login.html`.
- Move `app/index.html` -> `app/public/student/index.html`.
- Move `app/instructor.html` -> `app/public/instructor/index.html`.
- Move `app/admin.html` -> `app/public/admin/index.html`.
- Modify `app/package.json` to add backend scripts and dependencies.
- Modify `app/.gitignore` to ignore SQLite runtime files and uploads.
- Keep the existing React/Vite scaffold in place unless it blocks lint/static checks. The project direction is HTML-first, so backend scripts should not depend on the React app.

### New backend files

- Create `app/server/app.js`: Express app bootstrap, middleware, static assets, protected page routes, API routes, and error handler.
- Create `app/server/config/session.js`: session configuration.
- Create `app/server/db/database.js`: SQLite connection and helpers.
- Create `app/server/db/schema.sql`: database schema.
- Create `app/server/db/seed.js`: reset and seed local demo database.
- Create `app/server/middleware/auth.js`: `requireAuth`, `requireGuest`, and page redirect helpers.
- Create `app/server/middleware/requireRole.js`: role guard middleware.
- Create `app/server/middleware/errorHandler.js`: consistent JSON and HTML-safe error handling.
- Create `app/server/routes/auth.routes.js`: login, current user, logout.
- Create `app/server/routes/student.routes.js`: student dashboard, courses, registration, schedule, attendance, notifications, feedback, resources.
- Create `app/server/routes/instructor.routes.js`: instructor dashboard, courses, students, attendance, announcements, events, room availability, resources.
- Create `app/server/routes/admin.routes.js`: admin dashboard and CRUD endpoints.
- Create `app/server/services/auth.service.js`: credential verification and safe user DTOs.
- Create `app/server/services/student.service.js`: student queries and persistence.
- Create `app/server/services/instructor.service.js`: instructor queries and persistence.
- Create `app/server/services/admin.service.js`: admin CRUD and audit helpers.
- Create `app/server/utils/asyncHandler.js`: async route wrapper.
- Create `app/server/utils/httpError.js`: typed HTTP errors.
- Create `app/server/utils/validation.js`: small validation helpers.
- Create `app/server/utils/escapeHtml.js`: frontend-safe string escaping helper if inline rendering remains necessary.
- Create `app/server/scripts/check-static.js`: validate required HTML files exist after restructuring.

---

## Task 1: Add Backend Dependencies and Scripts

**Files:**
- Modify: `app/package.json`
- Modify: `app/.gitignore`

- [ ] **Step 1: Update package scripts and dependencies**

Modify `app/package.json` to include these scripts and dependencies while keeping existing React/Vite scripts available:

```json
{
  "name": "app",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "lint": "eslint .",
    "preview": "vite preview",
    "start": "node server/app.js",
    "dev:server": "node --watch server/app.js",
    "db:reset": "node server/db/seed.js",
    "check:static": "node server/scripts/check-static.js"
  },
  "dependencies": {
    "bcryptjs": "^2.4.3",
    "better-sqlite3": "^11.10.0",
    "express": "^4.21.2",
    "express-session": "^1.18.1",
    "lucide-react": "^1.18.0",
    "react": "^19.2.6",
    "react-dom": "^19.2.6"
  },
  "devDependencies": {
    "@eslint/js": "^10.0.1",
    "@types/react": "^19.2.14",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^4.7.0",
    "eslint": "^10.3.0",
    "eslint-plugin-react-hooks": "^7.1.1",
    "eslint-plugin-react-refresh": "^0.5.2",
    "globals": "^17.6.0",
    "vite": "^5.4.21"
  }
}
```

- [ ] **Step 2: Ignore local runtime files**

Append these lines to `app/.gitignore`:

```gitignore

# Local backend runtime
server/data
server/uploads
*.sqlite
*.sqlite-shm
*.sqlite-wal
```

- [ ] **Step 3: Install dependencies**

Run:

```bash
npm install
```

Expected: `package-lock.json` updates and install exits with code `0`.

- [ ] **Step 4: Do not commit**

Per user instruction, do not run `git commit`.

---

## Task 2: Reorganize HTML Frontend Files

**Files:**
- Move: `app/login.html` -> `app/public/login.html`
- Move: `app/index.html` -> `app/public/student/index.html`
- Move: `app/instructor.html` -> `app/public/instructor/index.html`
- Move: `app/admin.html` -> `app/public/admin/index.html`
- Create: `app/server/scripts/check-static.js`

- [ ] **Step 1: Create destination directories**

Create these directories:

```text
app/public/student
app/public/instructor
app/public/admin
app/server/scripts
```

- [ ] **Step 2: Move HTML files**

Move files exactly:

```text
app/login.html       -> app/public/login.html
app/index.html       -> app/public/student/index.html
app/instructor.html  -> app/public/instructor/index.html
app/admin.html       -> app/public/admin/index.html
```

- [ ] **Step 3: Add static file checker**

Create `app/server/scripts/check-static.js`:

```js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, '../..');

const requiredFiles = [
  'public/login.html',
  'public/student/index.html',
  'public/instructor/index.html',
  'public/admin/index.html',
];

const missing = requiredFiles.filter((relativePath) => {
  return !fs.existsSync(path.join(appRoot, relativePath));
});

if (missing.length > 0) {
  console.error(`Missing required static files:\n${missing.join('\n')}`);
  process.exit(1);
}

console.log('Static HTML structure is valid.');
```

- [ ] **Step 4: Run static check**

Run:

```bash
npm run check:static
```

Expected output includes:

```text
Static HTML structure is valid.
```

---

## Task 3: Add Core Backend Utilities

**Files:**
- Create: `app/server/utils/httpError.js`
- Create: `app/server/utils/asyncHandler.js`
- Create: `app/server/utils/validation.js`
- Create: `app/server/utils/escapeHtml.js`
- Create: `app/server/middleware/errorHandler.js`

- [ ] **Step 1: Create HTTP error helper**

Create `app/server/utils/httpError.js`:

```js
export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function httpError(status, code, message) {
  return new HttpError(status, code, message);
}
```

- [ ] **Step 2: Create async route wrapper**

Create `app/server/utils/asyncHandler.js`:

```js
export function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
```

- [ ] **Step 3: Create validation helpers**

Create `app/server/utils/validation.js`:

```js
import { httpError } from './httpError.js';

export function requireString(value, fieldName, { min = 1, max = 255 } = {}) {
  if (typeof value !== 'string') {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be a string.`);
  }

  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
  }
  if (trimmed.length > max) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be ${max} characters or fewer.`);
  }

  return trimmed;
}

export function optionalString(value, fieldName, { max = 255 } = {}) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return requireString(value, fieldName, { min: 1, max });
}

export function requireInteger(value, fieldName) {
  const numeric = Number(value);
  if (!Number.isInteger(numeric)) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be an integer.`);
  }
  return numeric;
}

export function requireEnum(value, fieldName, allowedValues) {
  if (!allowedValues.includes(value)) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be one of: ${allowedValues.join(', ')}.`);
  }
  return value;
}

export function requireRating(value, fieldName) {
  const rating = requireInteger(value, fieldName);
  if (rating < 1 || rating > 5) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be between 1 and 5.`);
  }
  return rating;
}

export function requireBoolean(value, fieldName) {
  if (typeof value !== 'boolean') {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be true or false.`);
  }
  return value;
}
```

- [ ] **Step 4: Create HTML escaping helper**

Create `app/server/utils/escapeHtml.js`:

```js
const replacements = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#039;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => replacements[char]);
}
```

- [ ] **Step 5: Create error handler**

Create `app/server/middleware/errorHandler.js`:

```js
import { HttpError } from '../utils/httpError.js';

export function errorHandler(err, req, res, _next) {
  const status = err instanceof HttpError ? err.status : 500;
  const code = err instanceof HttpError ? err.code : 'INTERNAL_SERVER_ERROR';
  const message = err instanceof HttpError ? err.message : 'Something went wrong.';

  if (status >= 500) {
    console.error(err);
  }

  if (req.path.startsWith('/api/')) {
    res.status(status).json({ error: { code, message } });
    return;
  }

  if (status === 401) {
    res.redirect('/login.html');
    return;
  }

  res.status(status).send(message);
}
```

- [ ] **Step 6: Run lint for new files**

Run:

```bash
npm run lint
```

Expected at this stage: lint may still fail because existing `src/App.jsx` has pre-existing React lint errors. New backend utility files should not add new lint errors.

---

## Task 4: Create SQLite Schema and Database Helper

**Files:**
- Create: `app/server/db/schema.sql`
- Create: `app/server/db/database.js`

- [ ] **Step 1: Create database schema**

Create `app/server/db/schema.sql`:

```sql
PRAGMA foreign_keys = ON;

DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS resources;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS announcements;
DROP TABLE IF EXISTS feedback;
DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS registrations;
DROP TABLE IF EXISTS course_sections;
DROP TABLE IF EXISTS rooms;
DROP TABLE IF EXISTS courses;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  university_id TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'instructor', 'admin')),
  department TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  credits INTEGER NOT NULL,
  department TEXT NOT NULL,
  room_type_required TEXT NOT NULL CHECK (room_type_required IN ('lecture', 'lab', 'amphitheater')),
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('lecture', 'lab', 'amphitheater')),
  equipment_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'maintenance', 'inactive'))
);

CREATE TABLE course_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  section TEXT NOT NULL,
  instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  room_id INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
  capacity INTEGER NOT NULL,
  semester TEXT NOT NULL,
  day TEXT NOT NULL CHECK (day IN ('mon', 'tue', 'wed', 'thu', 'fri')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  UNIQUE(course_id, section, semester)
);

CREATE TABLE registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_id INTEGER NOT NULL REFERENCES course_sections(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'dropped')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(student_id, section_id)
);

CREATE TABLE attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  section_id INTEGER NOT NULL REFERENCES course_sections(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(section_id, student_id, date)
);

CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_id INTEGER NOT NULL REFERENCES course_sections(id) ON DELETE CASCADE,
  course_rating INTEGER NOT NULL CHECK (course_rating BETWEEN 1 AND 5),
  instructor_rating INTEGER NOT NULL CHECK (instructor_rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  anonymous INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
  target_role TEXT CHECK (target_role IN ('student', 'instructor', 'admin', 'all')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  publish_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'scheduled', 'draft')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
  room_id INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE resources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_id INTEGER NOT NULL REFERENCES course_sections(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  target_role TEXT CHECK (target_role IN ('student', 'instructor', 'admin', 'all')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

- [ ] **Step 2: Create database connection helper**

Create `app/server/db/database.js`:

```js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, '../data');
const dbPath = path.join(dataDir, 'lu-scheduler.sqlite');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

export function readSchema() {
  return fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
}

export function resetDatabase() {
  db.exec(readSchema());
}

export function transaction(callback) {
  return db.transaction(callback)();
}
```

- [ ] **Step 3: Run a syntax check by importing database helper**

Run:

```bash
node -e "import('./server/db/database.js').then(() => console.log('db helper ok'))"
```

Expected output:

```text
db helper ok
```

---

## Task 5: Seed Demo Database

**Files:**
- Create: `app/server/db/seed.js`

- [ ] **Step 1: Create seed script**

Create `app/server/db/seed.js`:

```js
import bcrypt from 'bcryptjs';
import { db, resetDatabase, transaction } from './database.js';

const passwordHash = bcrypt.hashSync('password123', 10);

function insertUser(user) {
  return db.prepare(`
    INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, active)
    VALUES (@university_id, @name_en, @name_ar, @email, @password_hash, @role, @department, @active)
  `).run({ ...user, password_hash: passwordHash, active: user.active ? 1 : 0 }).lastInsertRowid;
}

function insertCourse(course) {
  return db.prepare(`
    INSERT INTO courses (code, name_en, name_ar, credits, department, room_type_required, active)
    VALUES (@code, @name_en, @name_ar, @credits, @department, @room_type_required, @active)
  `).run({ ...course, active: course.active ? 1 : 0 }).lastInsertRowid;
}

function insertRoom(room) {
  return db.prepare(`
    INSERT INTO rooms (name, capacity, type, equipment_json, status)
    VALUES (@name, @capacity, @type, @equipment_json, @status)
  `).run({ ...room, equipment_json: JSON.stringify(room.equipment) }).lastInsertRowid;
}

function main() {
  resetDatabase();

  transaction(() => {
    const studentId = insertUser({ university_id: '2024-0142', name_en: 'Ahmad Hassan', name_ar: 'أحمد حسن', email: 'student@lu.edu.lb', role: 'student', department: 'cs', active: true });
    const studentTwoId = insertUser({ university_id: '2024-0188', name_en: 'Lina Karam', name_ar: 'لينا كرم', email: 'lina.karam@lu.edu.lb', role: 'student', department: 'cs', active: true });
    const instructorId = insertUser({ university_id: 'INS-001', name_en: 'Dr. Sarah Mansour', name_ar: 'د. سارة منصور', email: 'instructor@lu.edu.lb', role: 'instructor', department: 'cs', active: true });
    const instructorTwoId = insertUser({ university_id: 'INS-002', name_en: 'Dr. Lina Haddad', name_ar: 'د. لينا حداد', email: 'l.haddad@lu.edu.lb', role: 'instructor', department: 'cs', active: true });
    const adminId = insertUser({ university_id: 'ADM-001', name_en: 'Admin User', name_ar: 'المدير', email: 'admin@lu.edu.lb', role: 'admin', department: 'cs', active: true });

    const csc310 = insertCourse({ code: 'CSC310', name_en: 'Data Structures', name_ar: 'هياكل البيانات', credits: 3, department: 'cs', room_type_required: 'lecture', active: true });
    const csc320 = insertCourse({ code: 'CSC320', name_en: 'Algorithms', name_ar: 'الخوارزميات', credits: 3, department: 'cs', room_type_required: 'lecture', active: true });
    const csc350 = insertCourse({ code: 'CSC350', name_en: 'Database Systems', name_ar: 'أنظمة قواعد البيانات', credits: 3, department: 'cs', room_type_required: 'lab', active: true });
    const mth201 = insertCourse({ code: 'MTH201', name_en: 'Linear Algebra', name_ar: 'الجبر الخطي', credits: 3, department: 'math', room_type_required: 'lecture', active: true });
    const eng201 = insertCourse({ code: 'ENG201', name_en: 'Technical English', name_ar: 'إنجليزية تقنية', credits: 2, department: 'eng', room_type_required: 'lecture', active: true });

    const b204 = insertRoom({ name: 'B204', capacity: 60, type: 'lecture', equipment: ['projector', 'whiteboard'], status: 'available' });
    const b310 = insertRoom({ name: 'B310', capacity: 45, type: 'lecture', equipment: ['projector', 'whiteboard'], status: 'available' });
    const lab3 = insertRoom({ name: 'Lab3', capacity: 30, type: 'lab', equipment: ['computers', 'projector'], status: 'available' });
    const c105 = insertRoom({ name: 'C105', capacity: 40, type: 'lecture', equipment: ['whiteboard'], status: 'available' });

    const insertSection = db.prepare(`
      INSERT INTO course_sections (course_id, section, instructor_id, room_id, capacity, semester, day, start_time, end_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const sec310 = insertSection.run(csc310, 'A', instructorId, b204, 42, 'Fall 2026', 'mon', '08:00', '09:30').lastInsertRowid;
    const sec320 = insertSection.run(csc320, 'B', instructorTwoId, b310, 38, 'Fall 2026', 'tue', '09:00', '10:30').lastInsertRowid;
    const sec350 = insertSection.run(csc350, 'A', instructorId, lab3, 36, 'Fall 2026', 'wed', '11:00', '12:30').lastInsertRowid;
    const secMth = insertSection.run(mth201, 'A', instructorTwoId, c105, 55, 'Fall 2026', 'thu', '10:00', '11:30').lastInsertRowid;
    const secEng = insertSection.run(eng201, 'C', instructorId, c105, 60, 'Fall 2026', 'fri', '13:00', '14:30').lastInsertRowid;

    const register = db.prepare('INSERT INTO registrations (student_id, section_id, status) VALUES (?, ?, ?)');
    [sec310, sec320, sec350].forEach((sectionId) => register.run(studentId, sectionId, 'registered'));
    [sec310, secMth, secEng].forEach((sectionId) => register.run(studentTwoId, sectionId, 'registered'));

    const attend = db.prepare('INSERT INTO attendance (section_id, student_id, date, status) VALUES (?, ?, ?, ?)');
    attend.run(sec310, studentId, '2026-06-22', 'present');
    attend.run(sec320, studentId, '2026-06-23', 'absent');
    attend.run(sec350, studentId, '2026-06-24', 'excused');
    attend.run(sec310, studentTwoId, '2026-06-22', 'present');

    db.prepare(`
      INSERT INTO feedback (student_id, section_id, course_rating, instructor_rating, comment, anonymous)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(studentId, sec310, 5, 5, 'Clear explanations and useful exercises.', 1);

    db.prepare(`
      INSERT INTO announcements (created_by, course_id, target_role, title, body, publish_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(instructorId, csc310, 'student', 'Room change — CSC310', 'B204 changes to B210 on Wednesday.', '2026-06-26', 'published');

    db.prepare(`
      INSERT INTO events (created_by, course_id, room_id, title, type, event_date, start_time, duration_minutes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(instructorId, csc310, b204, 'CSC310 Midterm Exam', 'exam', '2026-06-30', '10:00', 90);

    db.prepare(`
      INSERT INTO resources (instructor_id, section_id, title, type, file_name, file_path)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(instructorId, sec310, 'Chapter 1: Introduction to Data Structures', 'lecture', 'chapter-1.pdf', '/uploads/chapter-1.pdf');

    db.prepare(`
      INSERT INTO notifications (user_id, target_role, title, body, type)
      VALUES (?, ?, ?, ?, ?)
    `).run(studentId, null, 'Midterm schedule published', 'Check the exam section for updates.', 'announcement');

    db.prepare(`
      INSERT INTO audit_logs (user_id, action, details)
      VALUES (?, ?, ?)
    `).run(adminId, 'Database seeded', 'Initial LU Scheduler demo data loaded.');
  });

  console.log('Database reset and seeded.');
  console.log('Demo credentials: student@lu.edu.lb / instructor@lu.edu.lb / admin@lu.edu.lb with password password123');
}

main();
```

- [ ] **Step 2: Run seed script**

Run:

```bash
npm run db:reset
```

Expected output includes:

```text
Database reset and seeded.
```

---

## Task 6: Implement Auth Service and Middleware

**Files:**
- Create: `app/server/services/auth.service.js`
- Create: `app/server/config/session.js`
- Create: `app/server/middleware/auth.js`
- Create: `app/server/middleware/requireRole.js`

- [ ] **Step 1: Create auth service**

Create `app/server/services/auth.service.js`:

```js
import bcrypt from 'bcryptjs';
import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';

export function toSafeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    universityId: user.university_id,
    nameEn: user.name_en,
    nameAr: user.name_ar,
    email: user.email,
    role: user.role,
    department: user.department,
    active: Boolean(user.active),
  };
}

export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);
}

export function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function verifyLogin(email, password) {
  const user = findUserByEmail(email);
  if (!user || !user.active) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const passwordMatches = bcrypt.compareSync(password, user.password_hash);
  if (!passwordMatches) {
    throw httpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  return toSafeUser(user);
}
```

- [ ] **Step 2: Create session config**

Create `app/server/config/session.js`:

```js
import session from 'express-session';

export function sessionMiddleware() {
  return session({
    name: 'lu.sid',
    secret: process.env.SESSION_SECRET || 'local-demo-session-secret-change-before-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: 1000 * 60 * 60 * 8,
    },
  });
}
```

- [ ] **Step 3: Create auth middleware**

Create `app/server/middleware/auth.js`:

```js
import { findUserById, toSafeUser } from '../services/auth.service.js';
import { httpError } from '../utils/httpError.js';

export function attachCurrentUser(req, _res, next) {
  const userId = req.session?.userId;
  if (userId) {
    const user = findUserById(userId);
    req.user = user && user.active ? toSafeUser(user) : null;
  } else {
    req.user = null;
  }
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) {
    next(httpError(401, 'UNAUTHENTICATED', 'Please sign in.'));
    return;
  }
  next();
}

export function redirectIfAuthenticated(req, res, next) {
  if (!req.user) {
    next();
    return;
  }

  const target = roleHome(req.user.role);
  res.redirect(target);
}

export function roleHome(role) {
  if (role === 'student') return '/student/';
  if (role === 'instructor') return '/instructor/';
  if (role === 'admin') return '/admin/';
  return '/login.html';
}
```

- [ ] **Step 4: Create role middleware**

Create `app/server/middleware/requireRole.js`:

```js
import { httpError } from '../utils/httpError.js';

export function requireRole(...allowedRoles) {
  return function roleMiddleware(req, _res, next) {
    if (!req.user) {
      next(httpError(401, 'UNAUTHENTICATED', 'Please sign in.'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(httpError(403, 'FORBIDDEN', 'You do not have access to this resource.'));
      return;
    }

    next();
  };
}
```

---

## Task 7: Implement Auth Routes and Express App Shell

**Files:**
- Create: `app/server/routes/auth.routes.js`
- Create: `app/server/app.js`

- [ ] **Step 1: Create auth routes**

Create `app/server/routes/auth.routes.js`:

```js
import { Router } from 'express';
import { verifyLogin } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireString } from '../utils/validation.js';

export const authRouter = Router();

authRouter.post('/login', asyncHandler(async (req, res) => {
  const email = requireString(req.body.email, 'email', { max: 255 });
  const password = requireString(req.body.password, 'password', { max: 255 });
  const user = verifyLogin(email, password);

  req.session.userId = user.id;
  res.json({ user });
}));

authRouter.get('/me', (req, res) => {
  res.json({ user: req.user });
});

authRouter.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      next(err);
      return;
    }
    res.clearCookie('lu.sid');
    res.json({ ok: true });
  });
});
```

- [ ] **Step 2: Create Express app shell**

Create `app/server/app.js`:

```js
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionMiddleware } from './config/session.js';
import { attachCurrentUser, redirectIfAuthenticated, roleHome } from './middleware/auth.js';
import { requireRole } from './middleware/requireRole.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, '..');
const publicRoot = path.join(appRoot, 'public');

const app = express();
const port = Number(process.env.PORT || 3000);

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(sessionMiddleware());
app.use(attachCurrentUser);

app.get('/', (req, res) => {
  res.redirect(req.user ? roleHome(req.user.role) : '/login.html');
});

app.get('/login.html', redirectIfAuthenticated, (_req, res) => {
  res.sendFile(path.join(publicRoot, 'login.html'));
});

app.get('/student/', requireRole('student'), (_req, res) => {
  res.sendFile(path.join(publicRoot, 'student/index.html'));
});

app.get('/instructor/', requireRole('instructor'), (_req, res) => {
  res.sendFile(path.join(publicRoot, 'instructor/index.html'));
});

app.get('/admin/', requireRole('admin'), (_req, res) => {
  res.sendFile(path.join(publicRoot, 'admin/index.html'));
});

app.use('/assets', express.static(path.join(publicRoot, 'assets')));
app.use('/api/auth', authRouter);

app.use(errorHandler);

app.listen(port, () => {
  console.log(`LU Scheduler server running at http://localhost:${port}`);
});
```

- [ ] **Step 3: Start server**

Run:

```bash
npm start
```

Expected output includes:

```text
LU Scheduler server running at http://localhost:3000
```

Stop the server after confirming it starts.

---

## Task 8: Implement Student Service and Routes

**Files:**
- Create: `app/server/services/student.service.js`
- Create: `app/server/routes/student.routes.js`
- Modify: `app/server/app.js`

- [ ] **Step 1: Create student service**

Create `app/server/services/student.service.js`:

```js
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
    ORDER BY c.code, cs.section
  `).all(studentId);
}

export function registerStudentForSection(studentId, sectionId) {
  const section = db.prepare('SELECT id, capacity FROM course_sections WHERE id = ?').get(sectionId);
  if (!section) {
    throw httpError(404, 'SECTION_NOT_FOUND', 'Section not found.');
  }

  const existing = db.prepare('SELECT id FROM registrations WHERE student_id = ? AND section_id = ? AND status = ?').get(studentId, sectionId, 'registered');
  if (existing) {
    throw httpError(409, 'ALREADY_REGISTERED', 'You are already registered for this section.');
  }

  const count = db.prepare('SELECT COUNT(*) AS total FROM registrations WHERE section_id = ? AND status = ?').get(sectionId, 'registered').total;
  if (count >= section.capacity) {
    throw httpError(409, 'SECTION_FULL', 'This section is already full.');
  }

  db.prepare('INSERT INTO registrations (student_id, section_id, status) VALUES (?, ?, ?)').run(studentId, sectionId, 'registered');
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
    WHERE id = ? AND (user_id = ? OR target_role IN ('student', 'all'))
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

  db.prepare(`
    INSERT INTO feedback (student_id, section_id, course_rating, instructor_rating, comment, anonymous)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(studentId, payload.sectionId, payload.courseRating, payload.instructorRating, payload.comment, payload.anonymous ? 1 : 0);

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
```

- [ ] **Step 2: Create student routes**

Create `app/server/routes/student.routes.js`:

```js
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
```

- [ ] **Step 3: Register student routes in app shell**

Modify `app/server/app.js` imports:

```js
import { studentRouter } from './routes/student.routes.js';
```

Add after `app.use('/api/auth', authRouter);`:

```js
app.use('/api/student', requireRole('student'), studentRouter);
```

- [ ] **Step 4: Verify wrong-role protection manually**

Run server and use browser or curl after logging in as admin/instructor. Expected: calling `/api/student/dashboard` without a student session returns `401` or `403` depending on login state.

---

## Task 9: Implement Instructor Service and Routes

**Files:**
- Create: `app/server/services/instructor.service.js`
- Create: `app/server/routes/instructor.routes.js`
- Modify: `app/server/app.js`

- [ ] **Step 1: Create instructor service**

Create `app/server/services/instructor.service.js`:

```js
import { db } from '../db/database.js';
import { httpError } from '../utils/httpError.js';

export function getInstructorCourses(instructorId) {
  return db.prepare(`
    SELECT cs.id AS sectionId, c.code, c.name_en AS nameEn, c.name_ar AS nameAr, c.credits,
           cs.section, cs.semester, cs.day, cs.start_time AS startTime, cs.end_time AS endTime,
           r.name AS room, COUNT(reg.id) AS students
    FROM course_sections cs
    JOIN courses c ON c.id = cs.course_id
    LEFT JOIN rooms r ON r.id = cs.room_id
    LEFT JOIN registrations reg ON reg.section_id = cs.id AND reg.status = 'registered'
    WHERE cs.instructor_id = ?
    GROUP BY cs.id
    ORDER BY c.code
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

export function submitAttendance(instructorId, payload) {
  assertOwnSection(instructorId, payload.sectionId);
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
  const section = db.prepare('SELECT course_id FROM course_sections WHERE id = ? AND instructor_id = ?').get(payload.sectionId, instructorId);
  if (!section) {
    throw httpError(403, 'SECTION_FORBIDDEN', 'You can only create events for your own sections.');
  }

  const id = db.prepare(`
    INSERT INTO events (created_by, course_id, room_id, title, type, event_date, start_time, duration_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(instructorId, section.course_id, payload.roomId, payload.title, payload.type, payload.eventDate, payload.startTime, payload.durationMinutes).lastInsertRowid;

  return { id };
}

export function getRoomAvailability() {
  return db.prepare('SELECT id, name, capacity, type, equipment_json AS equipmentJson, status FROM rooms ORDER BY name').all();
}

export function createResource(instructorId, payload) {
  assertOwnSection(instructorId, payload.sectionId);
  const id = db.prepare(`
    INSERT INTO resources (instructor_id, section_id, title, type, file_name, file_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(instructorId, payload.sectionId, payload.title, payload.type, payload.fileName, `/uploads/${payload.fileName}`).lastInsertRowid;
  return { id };
}

export function getInstructorResources(instructorId) {
  return db.prepare(`
    SELECT res.id, res.title, res.type, res.file_name AS fileName, res.file_path AS filePath,
           res.uploaded_at AS uploadedAt, c.code
    FROM resources res
    JOIN course_sections cs ON cs.id = res.section_id
    JOIN courses c ON c.id = cs.course_id
    WHERE res.instructor_id = ?
    ORDER BY res.uploaded_at DESC
  `).all(instructorId);
}
```

- [ ] **Step 2: Create instructor routes**

Create `app/server/routes/instructor.routes.js`:

```js
import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireEnum, requireInteger, requireString } from '../utils/validation.js';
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

instructorRouter.get('/dashboard', (req, res) => res.json(getInstructorDashboard(req.user.id)));
instructorRouter.get('/courses', (req, res) => res.json({ courses: getInstructorCourses(req.user.id) }));
instructorRouter.get('/sections/:id/students', (req, res) => {
  const sectionId = requireInteger(req.params.id, 'id');
  res.json({ students: getSectionStudents(req.user.id, sectionId) });
});
instructorRouter.post('/attendance', asyncHandler(async (req, res) => {
  const records = Array.isArray(req.body.records) ? req.body.records.map((record) => ({
    studentId: requireInteger(record.studentId, 'studentId'),
    status: requireEnum(record.status, 'status', ['present', 'absent', 'excused']),
  })) : [];
  const payload = {
    sectionId: requireInteger(req.body.sectionId, 'sectionId'),
    date: requireString(req.body.date, 'date', { max: 20 }),
    records,
  };
  res.json(submitAttendance(req.user.id, payload));
}));
instructorRouter.post('/announcements', asyncHandler(async (req, res) => {
  const payload = {
    courseId: requireInteger(req.body.courseId, 'courseId'),
    title: requireString(req.body.title, 'title', { max: 255 }),
    body: requireString(req.body.body, 'body', { max: 2000 }),
    publishDate: requireString(req.body.publishDate, 'publishDate', { max: 20 }),
  };
  res.status(201).json(createAnnouncement(req.user.id, payload));
}));
instructorRouter.post('/events', asyncHandler(async (req, res) => {
  const payload = {
    sectionId: requireInteger(req.body.sectionId, 'sectionId'),
    roomId: requireInteger(req.body.roomId, 'roomId'),
    title: requireString(req.body.title, 'title', { max: 255 }),
    type: requireString(req.body.type, 'type', { max: 50 }),
    eventDate: requireString(req.body.eventDate, 'eventDate', { max: 20 }),
    startTime: requireString(req.body.startTime, 'startTime', { max: 20 }),
    durationMinutes: requireInteger(req.body.durationMinutes, 'durationMinutes'),
  };
  res.status(201).json(createEvent(req.user.id, payload));
}));
instructorRouter.get('/rooms/availability', (_req, res) => res.json({ rooms: getRoomAvailability() }));
instructorRouter.post('/resources', asyncHandler(async (req, res) => {
  const payload = {
    sectionId: requireInteger(req.body.sectionId, 'sectionId'),
    title: requireString(req.body.title, 'title', { max: 255 }),
    type: requireString(req.body.type, 'type', { max: 50 }),
    fileName: requireString(req.body.fileName, 'fileName', { max: 255 }),
  };
  res.status(201).json(createResource(req.user.id, payload));
}));
instructorRouter.get('/resources', (req, res) => res.json({ resources: getInstructorResources(req.user.id) }));
```

- [ ] **Step 3: Register instructor routes**

Modify `app/server/app.js` imports:

```js
import { instructorRouter } from './routes/instructor.routes.js';
```

Add after student routes:

```js
app.use('/api/instructor', requireRole('instructor'), instructorRouter);
```

---

## Task 10: Implement Admin Service and Routes

**Files:**
- Create: `app/server/services/admin.service.js`
- Create: `app/server/routes/admin.routes.js`
- Modify: `app/server/app.js`

- [ ] **Step 1: Create admin service**

Create `app/server/services/admin.service.js`:

```js
import bcrypt from 'bcryptjs';
import { db } from '../db/database.js';

const defaultPasswordHash = bcrypt.hashSync('password123', 10);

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
  return db.prepare('SELECT id, university_id AS universityId, name_en AS nameEn, name_ar AS nameAr, email, role, department, active FROM users ORDER BY role, name_en').all();
}

export function createUser(adminId, payload) {
  const id = db.prepare(`
    INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `).run(payload.universityId, payload.nameEn, payload.nameAr, payload.email, defaultPasswordHash, payload.role, payload.department).lastInsertRowid;
  audit(adminId, 'User created', `${payload.email} created.`);
  return { id };
}

export function updateUser(adminId, id, payload) {
  db.prepare(`
    UPDATE users SET name_en = ?, name_ar = ?, email = ?, role = ?, department = ?, active = ? WHERE id = ?
  `).run(payload.nameEn, payload.nameAr, payload.email, payload.role, payload.department, payload.active ? 1 : 0, id);
  audit(adminId, 'User updated', `User ${id} updated.`);
  return { ok: true };
}

export function listCourses() {
  return db.prepare('SELECT id, code, name_en AS nameEn, name_ar AS nameAr, credits, department, room_type_required AS roomTypeRequired, active FROM courses ORDER BY code').all();
}

export function createCourse(adminId, payload) {
  const id = db.prepare(`
    INSERT INTO courses (code, name_en, name_ar, credits, department, room_type_required, active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(payload.code, payload.nameEn, payload.nameAr, payload.credits, payload.department, payload.roomTypeRequired).lastInsertRowid;
  audit(adminId, 'Course created', `${payload.code} created.`);
  return { id };
}

export function updateCourse(adminId, id, payload) {
  db.prepare(`
    UPDATE courses SET code = ?, name_en = ?, name_ar = ?, credits = ?, department = ?, room_type_required = ?, active = ? WHERE id = ?
  `).run(payload.code, payload.nameEn, payload.nameAr, payload.credits, payload.department, payload.roomTypeRequired, payload.active ? 1 : 0, id);
  audit(adminId, 'Course updated', `Course ${id} updated.`);
  return { ok: true };
}

export function listRooms() {
  return db.prepare('SELECT id, name, capacity, type, equipment_json AS equipmentJson, status FROM rooms ORDER BY name').all();
}

export function createRoom(adminId, payload) {
  const id = db.prepare(`
    INSERT INTO rooms (name, capacity, type, equipment_json, status)
    VALUES (?, ?, ?, ?, ?)
  `).run(payload.name, payload.capacity, payload.type, JSON.stringify(payload.equipment), payload.status).lastInsertRowid;
  audit(adminId, 'Room created', `${payload.name} created.`);
  return { id };
}

export function updateRoom(adminId, id, payload) {
  db.prepare('UPDATE rooms SET name = ?, capacity = ?, type = ?, equipment_json = ?, status = ? WHERE id = ?')
    .run(payload.name, payload.capacity, payload.type, JSON.stringify(payload.equipment), payload.status, id);
  audit(adminId, 'Room updated', `Room ${id} updated.`);
  return { ok: true };
}

export function listSections() {
  return db.prepare(`
    SELECT cs.id, c.code, c.name_en AS courseName, cs.section, u.name_en AS instructorName,
           r.name AS room, cs.capacity, cs.semester, cs.day, cs.start_time AS startTime, cs.end_time AS endTime
    FROM course_sections cs
    JOIN courses c ON c.id = cs.course_id
    JOIN users u ON u.id = cs.instructor_id
    LEFT JOIN rooms r ON r.id = cs.room_id
    ORDER BY c.code, cs.section
  `).all();
}

export function createSection(adminId, payload) {
  const id = db.prepare(`
    INSERT INTO course_sections (course_id, section, instructor_id, room_id, capacity, semester, day, start_time, end_time)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(payload.courseId, payload.section, payload.instructorId, payload.roomId, payload.capacity, payload.semester, payload.day, payload.startTime, payload.endTime).lastInsertRowid;
  audit(adminId, 'Section created', `Section ${id} created.`);
  return { id };
}

export function updateSection(adminId, id, payload) {
  db.prepare(`
    UPDATE course_sections SET course_id = ?, section = ?, instructor_id = ?, room_id = ?, capacity = ?, semester = ?, day = ?, start_time = ?, end_time = ? WHERE id = ?
  `).run(payload.courseId, payload.section, payload.instructorId, payload.roomId, payload.capacity, payload.semester, payload.day, payload.startTime, payload.endTime, id);
  audit(adminId, 'Section updated', `Section ${id} updated.`);
  return { ok: true };
}

export function listRegistrations() {
  return db.prepare(`
    SELECT reg.id, s.name_en AS studentName, s.university_id AS universityId, c.code, cs.section, reg.status, reg.created_at AS createdAt
    FROM registrations reg
    JOIN users s ON s.id = reg.student_id
    JOIN course_sections cs ON cs.id = reg.section_id
    JOIN courses c ON c.id = cs.course_id
    ORDER BY reg.created_at DESC
  `).all();
}

export function updateRegistration(adminId, id, status) {
  db.prepare('UPDATE registrations SET status = ? WHERE id = ?').run(status, id);
  audit(adminId, 'Registration updated', `Registration ${id} set to ${status}.`);
  return { ok: true };
}

export function listAnnouncements() {
  return db.prepare('SELECT id, title, body, target_role AS targetRole, publish_date AS publishDate, status FROM announcements ORDER BY publish_date DESC').all();
}

export function createAnnouncement(adminId, payload) {
  const id = db.prepare(`
    INSERT INTO announcements (created_by, course_id, target_role, title, body, publish_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(adminId, payload.courseId, payload.targetRole, payload.title, payload.body, payload.publishDate, payload.status).lastInsertRowid;
  audit(adminId, 'Announcement created', `${payload.title} created.`);
  return { id };
}

export function listEvents() {
  return db.prepare('SELECT id, title, type, event_date AS eventDate, start_time AS startTime, duration_minutes AS durationMinutes FROM events ORDER BY event_date DESC').all();
}

export function listResources() {
  return db.prepare('SELECT id, title, type, file_name AS fileName, file_path AS filePath, uploaded_at AS uploadedAt FROM resources ORDER BY uploaded_at DESC').all();
}

export function listAuditLogs() {
  return db.prepare(`
    SELECT audit_logs.id, users.name_en AS userName, audit_logs.action, audit_logs.details, audit_logs.created_at AS createdAt
    FROM audit_logs
    LEFT JOIN users ON users.id = audit_logs.user_id
    ORDER BY audit_logs.created_at DESC, audit_logs.id DESC
    LIMIT 100
  `).all();
}

export function generateSchedule(adminId) {
  audit(adminId, 'Schedule generated', 'Demo schedule generation completed with existing rooms and sections.');
  return { ok: true, message: 'Demo schedule generated successfully.' };
}
```

- [ ] **Step 2: Create admin routes**

Create `app/server/routes/admin.routes.js`:

```js
import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { optionalString, requireBoolean, requireEnum, requireInteger, requireString } from '../utils/validation.js';
import {
  createAnnouncement,
  createCourse,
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
  updateCourse,
  updateRegistration,
  updateRoom,
  updateSection,
  updateUser,
} from '../services/admin.service.js';

export const adminRouter = Router();

function parseUserPayload(body) {
  return {
    universityId: requireString(body.universityId, 'universityId', { max: 50 }),
    nameEn: requireString(body.nameEn, 'nameEn', { max: 255 }),
    nameAr: requireString(body.nameAr, 'nameAr', { max: 255 }),
    email: requireString(body.email, 'email', { max: 255 }),
    role: requireEnum(body.role, 'role', ['student', 'instructor', 'admin']),
    department: requireString(body.department, 'department', { max: 50 }),
    active: body.active === undefined ? true : requireBoolean(body.active, 'active'),
  };
}

function parseCoursePayload(body) {
  return {
    code: requireString(body.code, 'code', { max: 30 }),
    nameEn: requireString(body.nameEn, 'nameEn', { max: 255 }),
    nameAr: requireString(body.nameAr, 'nameAr', { max: 255 }),
    credits: requireInteger(body.credits, 'credits'),
    department: requireString(body.department, 'department', { max: 50 }),
    roomTypeRequired: requireEnum(body.roomTypeRequired, 'roomTypeRequired', ['lecture', 'lab', 'amphitheater']),
    active: body.active === undefined ? true : requireBoolean(body.active, 'active'),
  };
}

function parseRoomPayload(body) {
  return {
    name: requireString(body.name, 'name', { max: 50 }),
    capacity: requireInteger(body.capacity, 'capacity'),
    type: requireEnum(body.type, 'type', ['lecture', 'lab', 'amphitheater']),
    equipment: Array.isArray(body.equipment) ? body.equipment.map(String) : [],
    status: requireEnum(body.status, 'status', ['available', 'maintenance', 'inactive']),
  };
}

function parseSectionPayload(body) {
  return {
    courseId: requireInteger(body.courseId, 'courseId'),
    section: requireString(body.section, 'section', { max: 10 }),
    instructorId: requireInteger(body.instructorId, 'instructorId'),
    roomId: requireInteger(body.roomId, 'roomId'),
    capacity: requireInteger(body.capacity, 'capacity'),
    semester: requireString(body.semester, 'semester', { max: 50 }),
    day: requireEnum(body.day, 'day', ['mon', 'tue', 'wed', 'thu', 'fri']),
    startTime: requireString(body.startTime, 'startTime', { max: 20 }),
    endTime: requireString(body.endTime, 'endTime', { max: 20 }),
  };
}

adminRouter.get('/dashboard', (_req, res) => res.json(getAdminDashboard()));
adminRouter.get('/users', (_req, res) => res.json({ users: listUsers() }));
adminRouter.post('/users', asyncHandler(async (req, res) => res.status(201).json(createUser(req.user.id, parseUserPayload(req.body)))));
adminRouter.patch('/users/:id', asyncHandler(async (req, res) => res.json(updateUser(req.user.id, requireInteger(req.params.id, 'id'), parseUserPayload(req.body)))));
adminRouter.get('/courses', (_req, res) => res.json({ courses: listCourses() }));
adminRouter.post('/courses', asyncHandler(async (req, res) => res.status(201).json(createCourse(req.user.id, parseCoursePayload(req.body)))));
adminRouter.patch('/courses/:id', asyncHandler(async (req, res) => res.json(updateCourse(req.user.id, requireInteger(req.params.id, 'id'), parseCoursePayload(req.body)))));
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
adminRouter.post('/announcements', asyncHandler(async (req, res) => {
  const payload = {
    courseId: req.body.courseId ? requireInteger(req.body.courseId, 'courseId') : null,
    targetRole: requireEnum(req.body.targetRole, 'targetRole', ['student', 'instructor', 'admin', 'all']),
    title: requireString(req.body.title, 'title', { max: 255 }),
    body: requireString(req.body.body, 'body', { max: 2000 }),
    publishDate: requireString(req.body.publishDate, 'publishDate', { max: 20 }),
    status: requireEnum(req.body.status, 'status', ['published', 'scheduled', 'draft']),
  };
  res.status(201).json(createAnnouncement(req.user.id, payload));
}));
adminRouter.patch('/announcements/:id', (_req, res) => res.json({ ok: true }));
adminRouter.get('/events', (_req, res) => res.json({ events: listEvents() }));
adminRouter.post('/events', (_req, res) => res.status(201).json({ ok: true }));
adminRouter.patch('/events/:id', (_req, res) => res.json({ ok: true }));
adminRouter.get('/resources', (_req, res) => res.json({ resources: listResources() }));
adminRouter.patch('/resources/:id', (_req, res) => res.json({ ok: true }));
adminRouter.get('/audit-logs', (_req, res) => res.json({ auditLogs: listAuditLogs() }));
adminRouter.post('/schedule/generate', (req, res) => res.json(generateSchedule(req.user.id)));
```

- [ ] **Step 3: Register admin routes**

Modify `app/server/app.js` imports:

```js
import { adminRouter } from './routes/admin.routes.js';
```

Add after instructor routes:

```js
app.use('/api/admin', requireRole('admin'), adminRouter);
```

---

## Task 11: Connect Login Page to Real Auth

**Files:**
- Modify: `app/public/login.html`

- [ ] **Step 1: Replace simulated login block**

In `handleLogin(e)`, replace the current `setTimeout` simulated login block with:

```js
      fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: state.email, password: state.password })
      })
        .then(async response => {
          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error?.message || 'Login failed');
          }
          return data;
        })
        .then(data => {
          if (state.rememberMe) {
            localStorage.setItem('luRememberMe', 'true');
            localStorage.setItem('luEmail', state.email);
            localStorage.setItem('luRole', data.user.role);
          } else {
            localStorage.removeItem('luRememberMe');
            localStorage.removeItem('luEmail');
            localStorage.removeItem('luRole');
          }

          const roleHome = {
            student: '/student/',
            instructor: '/instructor/',
            admin: '/admin/'
          };
          window.location.href = roleHome[data.user.role] || '/login.html';
        })
        .catch(error => {
          state.loading = false;
          state.passwordError = true;
          alert(error.message);
          render();
        });
```

- [ ] **Step 2: Map administrator role to admin**

The current login role buttons use `administrator`. Update the administrator role button to set `admin` instead:

```html
onclick="setRole('admin')"
```

And update role comparison from `state.role === 'administrator'` to:

```js
state.role === 'admin'
```

- [ ] **Step 3: Keep backend as source of truth**

The selected role in the login UI is cosmetic. Backend login must redirect based on the authenticated user's database role, not the selected frontend role.

---

## Task 12: Add Minimal API Bridge Helpers to HTML Pages

**Files:**
- Modify: `app/public/student/index.html`
- Modify: `app/public/instructor/index.html`
- Modify: `app/public/admin/index.html`

- [ ] **Step 1: Add shared API helper to each role page**

Near the top of each page script, add:

```js
async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  if (response.status === 401) {
    window.location.href = '/login.html';
    return null;
  }

  if (response.status === 403) {
    alert('You do not have access to this page.');
    window.location.href = '/login.html';
    return null;
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error?.message || 'Request failed');
  }
  return data;
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login.html';
}
```

- [ ] **Step 2: Wire logout buttons**

For each page, update logout button handlers to call:

```js
logout()
```

- [ ] **Step 3: Load current user on page start**

Add this initialization function to each role page and call it before or after the first render:

```js
async function loadCurrentUser() {
  const data = await api('/api/auth/me');
  if (data?.user) {
    window.currentUser = data.user;
  }
}
```

---

## Task 13: Connect High-Value Student Actions

**Files:**
- Modify: `app/public/student/index.html`

- [ ] **Step 1: Load student dashboard from API**

Add:

```js
async function loadStudentData() {
  const data = await api('/api/student/dashboard');
  if (!data) return;
  window.studentApiData = data;
  COURSES = data.courses.map(course => ({
    id: course.code,
    name: course.nameEn,
    nameAr: course.nameAr,
    credits: course.credits,
    sec: course.section,
    dr: course.instructorNameEn,
    drAr: course.instructorNameAr,
    n: course.capacity,
    color: '#D82018',
    sectionId: course.sectionId
  }));
  ATT = data.attendance.map(item => ({
    cid: item.code,
    tot: item.total || 0,
    p: item.present || 0,
    a: item.absent || 0,
    ex: item.excused || 0,
    mx: 6
  }));
  state.notifs = data.notifications.map(notification => ({
    id: notification.id,
    type: notification.type,
    t: notification.title,
    tAr: notification.title,
    b: notification.body,
    bAr: notification.body,
    time: 'now',
    read: Boolean(notification.readAt)
  }));
  render();
}
```

- [ ] **Step 2: Call student loader at startup**

Replace final `render();` startup with:

```js
render();
loadCurrentUser().then(loadStudentData).catch(error => alert(error.message));
```

- [ ] **Step 3: Persist course registration**

Inside `confirmRegistration()`, after calculating `selectedCoursesArray`, call API for each selected course that has a matching API section:

```js
      Promise.all(selectedCoursesArray.map(course => {
        const sectionId = course.sectionId || course.id;
        return api('/api/student/registrations', {
          method: 'POST',
          body: JSON.stringify({ sectionId })
        });
      }))
        .then(() => loadStudentData())
        .catch(error => alert(error.message));
```

If existing frontend registration data does not carry `sectionId`, keep the current visual registration behavior and prioritize API-backed display through `loadStudentData()`.

- [ ] **Step 4: Persist feedback submission**

Add an `onclick` to the feedback submit button:

```html
onclick="submitFeedback()"
```

Add function:

```js
function submitFeedback() {
  const selectedCourse = COURSES.find(course => course.id === state.fbCourse);
  if (!selectedCourse?.sectionId) {
    alert('Please select a registered course.');
    return;
  }

  api('/api/student/feedback', {
    method: 'POST',
    body: JSON.stringify({
      sectionId: selectedCourse.sectionId,
      courseRating: state.fbCR,
      instructorRating: state.fbIR || state.fbCR,
      comment: state.fbTxt,
      anonymous: state.fbAnon
    })
  })
    .then(() => {
      alert('Feedback submitted.');
      closeFeedbackModal();
    })
    .catch(error => alert(error.message));
}
```

---

## Task 14: Connect High-Value Instructor Actions

**Files:**
- Modify: `app/public/instructor/index.html`

- [ ] **Step 1: Load instructor dashboard from API**

Add:

```js
async function loadInstructorData() {
  const data = await api('/api/instructor/dashboard');
  if (!data) return;
  window.instructorApiData = data;
  render();
}
```

- [ ] **Step 2: Call instructor loader at startup**

Replace final startup render with:

```js
render();
loadCurrentUser().then(loadInstructorData).catch(error => alert(error.message));
```

- [ ] **Step 3: Add attendance persistence helper**

Add:

```js
function saveAttendance(sectionId, records) {
  return api('/api/instructor/attendance', {
    method: 'POST',
    body: JSON.stringify({
      sectionId,
      date: state.attendanceDate,
      records
    })
  });
}
```

- [ ] **Step 4: Use helper when attendance is submitted**

Where the page confirms or saves attendance, call:

```js
saveAttendance(Number(state.selectedCourse), [...state.attendedStudents].map(studentId => ({
  studentId: Number(studentId),
  status: 'present'
})))
  .then(() => alert('Attendance saved.'))
  .catch(error => alert(error.message));
```

If the current UI uses student IDs like `202301001` rather than database IDs, keep visual behavior and use `/api/instructor/sections/:id/students` data for the API-backed attendance modal.

---

## Task 15: Connect Admin Dashboard Data and CRUD Entry Points

**Files:**
- Modify: `app/public/admin/index.html`

- [ ] **Step 1: Load admin dashboard data**

Add:

```js
async function loadAdminData() {
  const [dashboard, users, courses, rooms, sections, registrations, announcements, events, resources, auditLogs] = await Promise.all([
    api('/api/admin/dashboard'),
    api('/api/admin/users'),
    api('/api/admin/courses'),
    api('/api/admin/rooms'),
    api('/api/admin/sections'),
    api('/api/admin/registrations'),
    api('/api/admin/announcements'),
    api('/api/admin/events'),
    api('/api/admin/resources'),
    api('/api/admin/audit-logs')
  ]);

  window.adminApiData = { dashboard, users, courses, rooms, sections, registrations, announcements, events, resources, auditLogs };
  render();
}
```

- [ ] **Step 2: Call admin loader at startup**

Replace final startup render with:

```js
render();
loadCurrentUser().then(loadAdminData).catch(error => alert(error.message));
```

- [ ] **Step 3: Wire schedule generation button**

Where the admin page triggers schedule generation, call:

```js
api('/api/admin/schedule/generate', { method: 'POST' })
  .then(data => alert(data.message || 'Schedule generated.'))
  .then(loadAdminData)
  .catch(error => alert(error.message));
```

- [ ] **Step 4: Keep visual widgets static if needed**

For Monday, admin analytics and sentiment widgets can continue using seeded frontend visual data while core CRUD and audit endpoints exist and return real database data.

---

## Task 16: Verification and Regression Smoke Checks

**Files:**
- No file changes expected, unless verification reveals issues.

- [ ] **Step 1: Reset database**

Run:

```bash
npm run db:reset
```

Expected output:

```text
Database reset and seeded.
```

- [ ] **Step 2: Check static structure**

Run:

```bash
npm run check:static
```

Expected output:

```text
Static HTML structure is valid.
```

- [ ] **Step 3: Run lint**

Run:

```bash
npm run lint
```

Expected: backend files pass lint. If lint still fails only because of the pre-existing `src/App.jsx` unused imports/static component issue, document that separately and do not block the HTML/backend demo on the React scaffold.

- [ ] **Step 4: Start server**

Run:

```bash
npm start
```

Expected output:

```text
LU Scheduler server running at http://localhost:3000
```

- [ ] **Step 5: Manual browser smoke test**

Open `http://localhost:3000` and verify:

```text
student@lu.edu.lb / password123 -> /student/
instructor@lu.edu.lb / password123 -> /instructor/
admin@lu.edu.lb / password123 -> /admin/
```

- [ ] **Step 6: Role boundary smoke test**

Verify:

```text
Logged-out user opening /student/ redirects to /login.html.
Student opening /admin/ receives forbidden behavior.
Instructor calling /api/admin/dashboard receives 403.
Admin calling /api/student/dashboard receives 403.
```

- [ ] **Step 7: Persistence smoke test**

Verify:

```text
Student feedback POST returns 201 and remains in SQLite.
Instructor attendance POST returns ok and remains in SQLite.
Admin schedule generation creates an audit log row.
```

---

## Self-Review Notes

- Spec coverage: The plan covers file restructuring, Express app, SQLite schema/seed, role-separated APIs, session auth, student/instructor/admin routes, high-value frontend integration, security checks, and validation.
- Placeholder scan: No `TBD`, `TODO`, or unspecified implementation steps remain. Nice-to-have work is explicitly out of Monday must-have scope.
- Type consistency: Backend payload names use camelCase in APIs and snake_case in SQLite. Services convert DB column names to API-friendly names where needed.
- User constraint: The plan explicitly avoids git commits.
