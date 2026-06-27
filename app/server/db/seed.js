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
  if (process.env.ALLOW_DB_RESET !== 'true' && !process.argv.includes('--force')) {
    console.error('Refusing to reset the database. Set ALLOW_DB_RESET=true or pass --force to confirm this destructive local demo reset.');
    process.exit(1);
  }

  resetDatabase({ force: true });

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
    const lab3 = insertRoom({ name: 'Lab3', capacity: 40, type: 'lab', equipment: ['computers', 'projector'], status: 'available' });
    const c105 = insertRoom({ name: 'C105', capacity: 60, type: 'lecture', equipment: ['whiteboard'], status: 'available' });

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

    const notify = db.prepare(`
      INSERT INTO notifications (user_id, target_role, title, body, type)
      VALUES (?, ?, ?, ?, ?)
    `);
    notify.run(studentId, null, 'Midterm schedule published', 'Check the exam section for updates.', 'announcement');
    notify.run(null, 'instructor', 'Room maintenance notice', 'Lab3 is available after scheduled maintenance.', 'system');

    db.prepare(`
      INSERT INTO audit_logs (user_id, action, details)
      VALUES (?, ?, ?)
    `).run(adminId, 'Database seeded', 'Initial LU Scheduler demo data loaded.');
  });

  console.log('Database reset and seeded.');
  console.log('Local demo only credentials: student@lu.edu.lb / instructor@lu.edu.lb / admin@lu.edu.lb with password password123');
}

main();
