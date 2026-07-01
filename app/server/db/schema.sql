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
DROP TABLE IF EXISTS instructor_courses;
DROP TABLE IF EXISTS major_courses;
DROP TABLE IF EXISTS majors;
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
  section TEXT CHECK (section IN ('English', 'French')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_fr TEXT NOT NULL DEFAULT '',
  name_ar TEXT NOT NULL,
  credits INTEGER NOT NULL CHECK (credits > 0),
  semester INTEGER NOT NULL DEFAULT 1,
  department TEXT NOT NULL,
  room_type_required TEXT NOT NULL CHECK (room_type_required IN ('lecture', 'lab', 'studio')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE majors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name_en TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL
);

CREATE TABLE major_courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  major_id INTEGER NOT NULL REFERENCES majors(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  credits INTEGER NOT NULL CHECK (credits > 0),
  sessions_per_week INTEGER NOT NULL DEFAULT 0,
  course_type TEXT NOT NULL CHECK (course_type IN ('Major', 'Elective', 'General')),
  UNIQUE(major_id, course_id)
);

CREATE TABLE instructor_courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  major_id INTEGER NOT NULL REFERENCES majors(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  UNIQUE(instructor_id, major_id, course_id)
);

CREATE TABLE rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  type TEXT NOT NULL CHECK (type IN ('lecture', 'lab', 'studio')),
  equipment_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'unavailable'))
);

CREATE TABLE course_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  section TEXT NOT NULL,
  instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  room_id INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  semester TEXT NOT NULL,
  day TEXT NOT NULL CHECK (day IN ('mon', 'tue', 'wed', 'thu', 'fri')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  CHECK (start_time < end_time),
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
  anonymous INTEGER NOT NULL DEFAULT 1 CHECK (anonymous IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(student_id, section_id)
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
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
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
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((user_id IS NOT NULL AND target_role IS NULL) OR (user_id IS NULL AND target_role IS NOT NULL))
);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER course_sections_instructor_role_insert
BEFORE INSERT ON course_sections
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.instructor_id), '') != 'instructor'
BEGIN
  SELECT RAISE(ABORT, 'course_sections.instructor_id must reference an instructor');
END;

CREATE TRIGGER course_sections_instructor_role_update
BEFORE UPDATE ON course_sections
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.instructor_id), '') != 'instructor'
BEGIN
  SELECT RAISE(ABORT, 'course_sections.instructor_id must reference an instructor');
END;

CREATE TRIGGER registrations_student_role_insert
BEFORE INSERT ON registrations
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.student_id), '') != 'student'
BEGIN
  SELECT RAISE(ABORT, 'registrations.student_id must reference a student');
END;

CREATE TRIGGER registrations_student_role_update
BEFORE UPDATE ON registrations
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.student_id), '') != 'student'
BEGIN
  SELECT RAISE(ABORT, 'registrations.student_id must reference a student');
END;

CREATE TRIGGER attendance_student_role_insert
BEFORE INSERT ON attendance
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.student_id), '') != 'student'
BEGIN
  SELECT RAISE(ABORT, 'attendance.student_id must reference a student');
END;

CREATE TRIGGER attendance_student_role_update
BEFORE UPDATE ON attendance
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.student_id), '') != 'student'
BEGIN
  SELECT RAISE(ABORT, 'attendance.student_id must reference a student');
END;

CREATE TRIGGER feedback_student_role_insert
BEFORE INSERT ON feedback
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.student_id), '') != 'student'
BEGIN
  SELECT RAISE(ABORT, 'feedback.student_id must reference a student');
END;

CREATE TRIGGER feedback_student_role_update
BEFORE UPDATE ON feedback
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.student_id), '') != 'student'
BEGIN
  SELECT RAISE(ABORT, 'feedback.student_id must reference a student');
END;

CREATE TRIGGER instructor_courses_role_insert
BEFORE INSERT ON instructor_courses
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.instructor_id), '') != 'instructor'
BEGIN
  SELECT RAISE(ABORT, 'instructor_courses.instructor_id must reference an instructor');
END;

CREATE TRIGGER instructor_courses_role_update
BEFORE UPDATE ON instructor_courses
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.instructor_id), '') != 'instructor'
BEGIN
  SELECT RAISE(ABORT, 'instructor_courses.instructor_id must reference an instructor');
END;

CREATE TRIGGER resources_instructor_role_insert
BEFORE INSERT ON resources
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.instructor_id), '') != 'instructor'
BEGIN
  SELECT RAISE(ABORT, 'resources.instructor_id must reference an instructor');
END;

CREATE TRIGGER resources_instructor_role_update
BEFORE UPDATE ON resources
WHEN COALESCE((SELECT role FROM users WHERE id = NEW.instructor_id), '') != 'instructor'
BEGIN
  SELECT RAISE(ABORT, 'resources.instructor_id must reference an instructor');
END;
