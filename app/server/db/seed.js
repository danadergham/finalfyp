import bcrypt from 'bcryptjs';
import argon2 from 'argon2';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { db, resetDatabase, transaction } from './database.js';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const passwordHash = bcrypt.hashSync('password123', 10);
// Imported students' original password hashes are unverifiable (we don't have plaintext),
// so all imported students share one known demo password, hashed with argon2 to exercise
// the argon2 verification path added in auth.service.js.
const studentPasswordHash = await argon2.hash('password123');

const MAJOR_NAMES = {
  'Journalism':              'الصحافة',
  'Marketing & Advertising': 'التسويق والإعلان',
  'Public Relations':        'العلاقات العامة',
  'Data Science':            'علم البيانات',
  'Information Management':  'إدارة المعلومات',
};

const MATRIX_TO_MAJOR = {
  'Journalism Matrix':              'Journalism',
  'Marketing & Advertis Matrix':    'Marketing & Advertising',
  'Public Relations Matrix':        'Public Relations',
  'Data Science Matrix':            'Data Science',
  'Information Manageme Matrix':    'Information Management',
};

function main() {
  if (process.env.ALLOW_DB_RESET !== 'true' && !process.argv.includes('--force')) {
    console.error('Refusing to reset the database. Set ALLOW_DB_RESET=true or pass --force.');
    process.exit(1);
  }

  const xlsxPath = path.join(__dirname, 'Database_fyp.xlsx');
  const wb = XLSX.readFile(xlsxPath);

  resetDatabase({ force: true });

  let totalCourses = 0;
  let totalInstructors = 0;
  let totalStudents = 0;

  transaction(() => {
    // ── MAJORS ──────────────────────────────────────────────────────────────
    const insertMajor = db.prepare('INSERT INTO majors (name_en, name_ar) VALUES (?, ?)');
    const majorIds = {};
    for (const [en, ar] of Object.entries(MAJOR_NAMES)) {
      majorIds[en] = insertMajor.run(en, ar).lastInsertRowid;
    }

    // ── COURSES (from Master List) ──────────────────────────────────────────
    const masterRows = XLSX.utils.sheet_to_json(wb.Sheets['Courses Master List']);
    const insertCourse = db.prepare(`
      INSERT INTO courses (code, name_en, name_fr, name_ar, credits, semester, department, room_type_required, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const courseIds = {};

    const MAJOR_KEYS = Object.keys(MAJOR_NAMES);
    for (const row of masterRows) {
      const code = row['Course Code'];
      const semester = row['Semester'] || 1;
      const maxCredits = getMaxCredits(code, wb) || 4;
      const dept = MAJOR_KEYS.find(m => row[m] === 1) || 'Information Management';
      const id = insertCourse.run(
        code,
        row['Course Name (English)'],
        row['Course Name (French)'] || '',
        row['Course Name (Arabic)'] || '',
        maxCredits,
        semester,
        dept,
        'lecture'
      ).lastInsertRowid;
      courseIds[code] = id;
    }

    // ── MAJOR_COURSES (from per-major sheets) ───────────────────────────────
    const insertMajorCourse = db.prepare(`
      INSERT INTO major_courses (major_id, course_id, credits, sessions_per_week, course_type)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const majorName of Object.keys(MAJOR_NAMES)) {
      const sheet = wb.Sheets[majorName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json(sheet);
      for (const row of rows) {
        const code = row['Course Code'];
        const courseId = courseIds[code];
        if (!courseId) continue;
        insertMajorCourse.run(
          majorIds[majorName],
          courseId,
          row['Credits'] || 4,
          row['Sessions/Week'] || 0,
          row['Course Type'] || 'Major'
        );
      }
    }

    // ── ROOMS ───────────────────────────────────────────────────────────────
    const insertRoom = db.prepare(`
      INSERT INTO rooms (name, capacity, type, equipment_json, status)
      VALUES (?, ?, ?, ?, 'available')
    `);
    const roomIds = {};
    const rooms = [
      { name: '101', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '102', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '103', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '104', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '105', capacity: 30, type: 'lecture', eq: [] },
      { name: '106', capacity: 40, type: 'lecture', eq: ['projector'] },
      { name: '201', capacity: 40, type: 'lecture', eq: ['projector'] },
      { name: '202', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '203', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '204', capacity: 30, type: 'lecture', eq: [] },
      { name: '205', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '206', capacity: 40, type: 'lecture', eq: ['projector'] },
      { name: '604', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '605', capacity: 30, type: 'lecture', eq: ['projector'] },
      { name: '606', capacity: 25, type: 'lecture', eq: ['projector'] },
      { name: '607', capacity: 50, type: 'lecture', eq: ['projector'] },
      { name: '608', capacity: 50, type: 'lecture', eq: ['projector'] },
      { name: 'Computer Lab',    capacity: 25, type: 'lab', eq: ['projector'] },
      { name: 'Farah Omar Lab',  capacity: 25, type: 'lab', eq: [] },
      { name: 'Studio',          capacity: 25, type: 'studio', eq: [] },
    ];
    for (const r of rooms) {
      roomIds[r.name] = insertRoom.run(r.name, r.capacity, r.type, JSON.stringify(r.eq)).lastInsertRowid;
    }

    // ── ADMIN USER ──────────────────────────────────────────────────────────
    const insertUser = db.prepare(`
      INSERT INTO users (university_id, name_en, name_ar, email, password_hash, role, department, section, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const adminId = insertUser.run(
      'ADM-001', 'Admin User', 'المدير', 'admin@lu.edu.lb',
      passwordHash, 'admin', 'information', null
    ).lastInsertRowid;

    // ── INSTRUCTORS (from Matrix sheets, deduplicated) ──────────────────────
    const allInstructors = new Map();
    const instructorMajorCourseTriples = [];

    for (const [sheetName, majorName] of Object.entries(MATRIX_TO_MAJOR)) {
      const sheet = wb.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json(sheet);

      const majorSheet = wb.Sheets[majorName];
      const majorCourseCodes = majorSheet
        ? XLSX.utils.sheet_to_json(majorSheet).map(r => r['Course Code'])
        : [];

      for (const row of rows) {
        const id = row['ID'];
        const nameAr = row['Doctor Name (Arabic)'] || '';
        const nameEn = row['Name (English)'] || '';

        if (!id || !nameEn) continue;

        if (!allInstructors.has(id)) {
          allInstructors.set(id, { id, nameEn, nameAr, dept: majorName });
        }

        for (const code of majorCourseCodes) {
          if (row[code] === 1) {
            instructorMajorCourseTriples.push({ uniId: id, majorName, code });
          }
        }
      }
    }

    const instructorDbIds = {};
    const usedEmails = new Set(['admin@lu.edu.lb']);

    for (const [uniId, instr] of allInstructors) {
      let email = generateEmail(instr.nameEn);
      while (usedEmails.has(email)) {
        email = email.replace('@', `${Math.floor(Math.random() * 100)}@`);
      }
      usedEmails.add(email);

      const dbId = insertUser.run(
        uniId, instr.nameEn, instr.nameAr, email,
        passwordHash, 'instructor', instr.dept, null
      ).lastInsertRowid;
      instructorDbIds[uniId] = dbId;
    }

    // ── INSTRUCTOR_COURSES (per major, so multi-department doctors are tracked correctly) ──
    const insertInstrCourse = db.prepare(`
      INSERT OR IGNORE INTO instructor_courses (instructor_id, major_id, course_id)
      VALUES (?, ?, ?)
    `);

    for (const { uniId, majorName, code } of instructorMajorCourseTriples) {
      const instrDbId = instructorDbIds[uniId];
      const courseDbId = courseIds[code];
      const majorId = majorIds[majorName];
      if (!instrDbId || !courseDbId || !majorId) continue;
      insertInstrCourse.run(instrDbId, majorId, courseDbId);
    }

    // ── STUDENTS (from Students sheet) ───────────────────────────────────────
    const studentIds = {};
    const studentSheet = wb.Sheets['Students'];
    if (studentSheet) {
      const studentRows = XLSX.utils.sheet_to_json(studentSheet);
      for (const row of studentRows) {
        const uid = String(row['Student ID']);
        const nameEn = row['Full Name (English)'] || '';
        const nameAr = row['Full Name (Arabic)'] || '';
        const department = row['Department'] || 'Information Management';
        const section = row['Section'] || null;
        const email = String(row['Email'] || '').toLowerCase();
        if (!uid || !email) continue;

        const dbId = insertUser.run(
          uid, nameEn, nameAr, email,
          studentPasswordHash, 'student', department, section
        ).lastInsertRowid;
        studentIds[uid] = dbId;
      }
      totalStudents = studentRows.length;
    }

    // No course sections are seeded — the schedule starts empty until an admin
    // generates it from the Schedule Engine, so room utilization reflects reality.

    // ── DEMO ANNOUNCEMENTS ──────────────────────────────────────────────────
    db.prepare(`INSERT INTO announcements (created_by, course_id, target_role, title, body, publish_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(adminId, null, 'all', 'Registration Period Open', 'Course registration for Fall 2026 is now open for all majors in the Faculty of Information.', '2026-08-20', 'published');

    // ── AUDIT LOG ───────────────────────────────────────────────────────────
    totalCourses = Object.keys(courseIds).length;
    totalInstructors = allInstructors.size;
    totalStudents = Object.keys(studentIds).length;

    db.prepare(`INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)`)
      .run(adminId, 'Database seeded', `Imported ${totalCourses} courses, ${totalInstructors} instructors, ${totalStudents} students, 5 majors from Excel.`);
  });

  console.log('Database seeded from Excel successfully.');
  console.log(`  ${totalCourses} courses imported`);
  console.log(`  ${totalInstructors} instructors imported`);
  console.log(`  ${totalStudents} students imported (password: password123, argon2-hashed)`);
  console.log(`  5 majors: Journalism, Marketing & Advertising, Public Relations, Data Science, Information Management`);
  console.log('Demo credentials:');
  console.log('  admin@lu.edu.lb     (admin, password: password123)');
  console.log('  instructors         (password: password123)');
  console.log('  students            (password: password123)');
}

function getMaxCredits(code, wb) {
  let max = 0;
  for (const majorName of Object.keys(MAJOR_NAMES)) {
    const sheet = wb.Sheets[majorName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json(sheet);
    const match = rows.find(r => r['Course Code'] === code);
    if (match && match['Credits'] > max) max = match['Credits'];
  }
  return max || 4;
}

function generateEmail(nameEn) {
  const parts = nameEn.toLowerCase().replace(/[^a-z\s-]/g, '').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}.${parts[parts.length - 1]}@lu.edu.lb`;
  }
  return `${parts[0]}@lu.edu.lb`;
}

main();
