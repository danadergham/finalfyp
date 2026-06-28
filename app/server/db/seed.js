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

// 6 non-overlapping slots for the 6 courses each department runs per semester
const SLOTS = [
  { day: 'mon', start: '08:00', end: '09:30' },
  { day: 'mon', start: '10:00', end: '11:30' },
  { day: 'tue', start: '08:00', end: '09:30' },
  { day: 'tue', start: '10:00', end: '11:30' },
  { day: 'wed', start: '08:00', end: '09:30' },
  { day: 'wed', start: '10:00', end: '11:30' },
];

const CURRICULUM = {
  cs: {
    semesters: {
      'Fall 2024': [
        { code: 'CS101', name_en: 'Introduction to Programming',   name_ar: 'مقدمة في البرمجة',                  type: 'lecture' },
        { code: 'CS102', name_en: 'Discrete Mathematics',          name_ar: 'الرياضيات المنفصلة',                type: 'lecture' },
        { code: 'CS103', name_en: 'Computer Organization',         name_ar: 'تنظيم الحاسوب',                    type: 'lecture' },
        { code: 'CS104', name_en: 'Calculus I',                    name_ar: 'حساب التفاضل والتكامل I',           type: 'lecture' },
        { code: 'CS105', name_en: 'English Communication I',       name_ar: 'التواصل بالإنجليزية I',             type: 'lecture' },
        { code: 'CS106', name_en: 'Introduction to Logic',         name_ar: 'مقدمة في المنطق',                  type: 'lecture' },
      ],
      'Spring 2025': [
        { code: 'CS111', name_en: 'Object-Oriented Programming',   name_ar: 'البرمجة كائنية التوجه',             type: 'lab'     },
        { code: 'CS112', name_en: 'Calculus II',                   name_ar: 'حساب التفاضل والتكامل II',          type: 'lecture' },
        { code: 'CS113', name_en: 'Digital Logic Design',          name_ar: 'تصميم المنطق الرقمي',               type: 'lecture' },
        { code: 'CS114', name_en: 'Introduction to Databases',     name_ar: 'مقدمة في قواعد البيانات',           type: 'lecture' },
        { code: 'CS115', name_en: 'English Communication II',      name_ar: 'التواصل بالإنجليزية II',            type: 'lecture' },
        { code: 'CS116', name_en: 'Statistics and Probability',    name_ar: 'الإحصاء والاحتمالات',               type: 'lecture' },
      ],
      'Fall 2025': [
        { code: 'CS201', name_en: 'Data Structures',               name_ar: 'هياكل البيانات',                   type: 'lecture' },
        { code: 'CS202', name_en: 'Analysis of Algorithms',        name_ar: 'تحليل الخوارزميات',                 type: 'lecture' },
        { code: 'CS203', name_en: 'Operating Systems',             name_ar: 'أنظمة التشغيل',                    type: 'lecture' },
        { code: 'CS204', name_en: 'Computer Networks',             name_ar: 'شبكات الحاسوب',                    type: 'lecture' },
        { code: 'CS205', name_en: 'Software Engineering',          name_ar: 'هندسة البرمجيات',                  type: 'lecture' },
        { code: 'CS206', name_en: 'Linear Algebra',                name_ar: 'الجبر الخطي',                      type: 'lecture' },
      ],
      'Spring 2026': [
        { code: 'CS211', name_en: 'Database Systems',              name_ar: 'أنظمة قواعد البيانات',              type: 'lab'     },
        { code: 'CS212', name_en: 'Web Development',               name_ar: 'تطوير الويب',                      type: 'lab'     },
        { code: 'CS213', name_en: 'Computer Architecture',         name_ar: 'معمارية الحاسوب',                  type: 'lecture' },
        { code: 'CS214', name_en: 'Artificial Intelligence',       name_ar: 'الذكاء الاصطناعي',                 type: 'lecture' },
        { code: 'CS215', name_en: 'Theory of Computation',         name_ar: 'نظرية الحوسبة',                    type: 'lecture' },
        { code: 'CS216', name_en: 'Human-Computer Interaction',    name_ar: 'التفاعل بين الإنسان والحاسوب',     type: 'lecture' },
      ],
      'Fall 2026': [
        { code: 'CS301', name_en: 'Machine Learning',              name_ar: 'تعلم الآلة',                       type: 'lecture' },
        { code: 'CS302', name_en: 'Computer Security',             name_ar: 'أمن الحاسوب',                      type: 'lecture' },
        { code: 'CS303', name_en: 'Distributed Systems',           name_ar: 'الأنظمة الموزعة',                  type: 'lecture' },
        { code: 'CS304', name_en: 'Mobile App Development',        name_ar: 'تطوير تطبيقات الجوال',             type: 'lab'     },
        { code: 'CS305', name_en: 'Compiler Design',               name_ar: 'تصميم المترجمات',                  type: 'lecture' },
        { code: 'CS306', name_en: 'Capstone Project I',            name_ar: 'مشروع التخرج I',                   type: 'lecture' },
      ],
      'Spring 2027': [
        { code: 'CS311', name_en: 'Deep Learning',                 name_ar: 'التعلم العميق',                    type: 'lecture' },
        { code: 'CS312', name_en: 'Cloud Computing',               name_ar: 'الحوسبة السحابية',                 type: 'lecture' },
        { code: 'CS313', name_en: 'Big Data Analytics',            name_ar: 'تحليل البيانات الضخمة',            type: 'lecture' },
        { code: 'CS314', name_en: 'IoT Systems',                   name_ar: 'أنظمة إنترنت الأشياء',             type: 'lab'     },
        { code: 'CS315', name_en: 'Capstone Project II',           name_ar: 'مشروع التخرج II',                  type: 'lecture' },
        { code: 'CS316', name_en: 'Professional Ethics',           name_ar: 'الأخلاقيات المهنية',               type: 'lecture' },
      ],
    },
  },
  it: {
    semesters: {
      'Fall 2024': [
        { code: 'IT101', name_en: 'Fundamentals of IT',            name_ar: 'أساسيات تكنولوجيا المعلومات',      type: 'lecture' },
        { code: 'IT102', name_en: 'Introduction to Networks',      name_ar: 'مقدمة في الشبكات',                 type: 'lecture' },
        { code: 'IT103', name_en: 'Computer Hardware',             name_ar: 'عتاد الحاسوب',                     type: 'lecture' },
        { code: 'IT104', name_en: 'Mathematics for IT',            name_ar: 'الرياضيات لتكنولوجيا المعلومات',   type: 'lecture' },
        { code: 'IT105', name_en: 'Business English I',            name_ar: 'الإنجليزية التجارية I',            type: 'lecture' },
        { code: 'IT106', name_en: 'Introduction to Cybersecurity', name_ar: 'مقدمة في الأمن السيبراني',         type: 'lecture' },
      ],
      'Spring 2025': [
        { code: 'IT111', name_en: 'Network Administration',        name_ar: 'إدارة الشبكات',                    type: 'lab'     },
        { code: 'IT112', name_en: 'Web Technologies',              name_ar: 'تقنيات الويب',                     type: 'lab'     },
        { code: 'IT113', name_en: 'Database Fundamentals',         name_ar: 'أساسيات قواعد البيانات',           type: 'lecture' },
        { code: 'IT114', name_en: 'System Administration',         name_ar: 'إدارة الأنظمة',                    type: 'lecture' },
        { code: 'IT115', name_en: 'Business English II',           name_ar: 'الإنجليزية التجارية II',           type: 'lecture' },
        { code: 'IT116', name_en: 'Project Management Basics',     name_ar: 'أساسيات إدارة المشاريع',           type: 'lecture' },
      ],
      'Fall 2025': [
        { code: 'IT201', name_en: 'Network Security',              name_ar: 'أمن الشبكات',                      type: 'lecture' },
        { code: 'IT202', name_en: 'Linux Administration',          name_ar: 'إدارة لينكس',                      type: 'lab'     },
        { code: 'IT203', name_en: 'Cloud Services',                name_ar: 'الخدمات السحابية',                 type: 'lecture' },
        { code: 'IT204', name_en: 'IT Infrastructure',             name_ar: 'البنية التحتية لتكنولوجيا المعلومات', type: 'lecture' },
        { code: 'IT205', name_en: 'Data Management',               name_ar: 'إدارة البيانات',                   type: 'lecture' },
        { code: 'IT206', name_en: 'Scripting and Automation',      name_ar: 'البرمجة النصية والأتمتة',          type: 'lab'     },
      ],
      'Spring 2026': [
        { code: 'IT211', name_en: 'Enterprise Networks',           name_ar: 'شبكات المؤسسات',                   type: 'lecture' },
        { code: 'IT212', name_en: 'Server Administration',         name_ar: 'إدارة الخوادم',                    type: 'lab'     },
        { code: 'IT213', name_en: 'IT Service Management',         name_ar: 'إدارة خدمات تكنولوجيا المعلومات', type: 'lecture' },
        { code: 'IT214', name_en: 'Wireless Networks',             name_ar: 'الشبكات اللاسلكية',                type: 'lecture' },
        { code: 'IT215', name_en: 'Virtualization Technologies',   name_ar: 'تقنيات المحاكاة الافتراضية',       type: 'lecture' },
        { code: 'IT216', name_en: 'Business Intelligence',         name_ar: 'ذكاء الأعمال',                     type: 'lecture' },
      ],
      'Fall 2026': [
        { code: 'IT301', name_en: 'Advanced Cybersecurity',        name_ar: 'الأمن السيبراني المتقدم',          type: 'lecture' },
        { code: 'IT302', name_en: 'Network Architecture',          name_ar: 'معمارية الشبكات',                  type: 'lecture' },
        { code: 'IT303', name_en: 'IT Project Management',         name_ar: 'إدارة مشاريع تكنولوجيا المعلومات', type: 'lecture' },
        { code: 'IT304', name_en: 'Penetration Testing',           name_ar: 'اختبار الاختراق',                  type: 'lab'     },
        { code: 'IT305', name_en: 'IT Governance',                 name_ar: 'حوكمة تكنولوجيا المعلومات',       type: 'lecture' },
        { code: 'IT306', name_en: 'Capstone Project I',            name_ar: 'مشروع التخرج I',                   type: 'lecture' },
      ],
      'Spring 2027': [
        { code: 'IT311', name_en: 'Digital Transformation',        name_ar: 'التحول الرقمي',                    type: 'lecture' },
        { code: 'IT312', name_en: 'IT Audit and Compliance',       name_ar: 'تدقيق تكنولوجيا المعلومات والامتثال', type: 'lecture' },
        { code: 'IT313', name_en: 'Enterprise Architecture',       name_ar: 'معمارية المؤسسات',                 type: 'lecture' },
        { code: 'IT314', name_en: 'IT Strategy',                   name_ar: 'استراتيجية تكنولوجيا المعلومات',  type: 'lecture' },
        { code: 'IT315', name_en: 'Capstone Project II',           name_ar: 'مشروع التخرج II',                  type: 'lecture' },
        { code: 'IT316', name_en: 'Professional Ethics',           name_ar: 'الأخلاقيات المهنية',               type: 'lecture' },
      ],
    },
  },
  ba: {
    semesters: {
      'Fall 2024': [
        { code: 'BA101', name_en: 'Principles of Management',      name_ar: 'مبادئ الإدارة',                    type: 'lecture' },
        { code: 'BA102', name_en: 'Microeconomics',                name_ar: 'الاقتصاد الجزئي',                  type: 'lecture' },
        { code: 'BA103', name_en: 'Business Mathematics',          name_ar: 'الرياضيات التجارية',               type: 'lecture' },
        { code: 'BA104', name_en: 'Introduction to Accounting',    name_ar: 'مقدمة في المحاسبة',                type: 'lecture' },
        { code: 'BA105', name_en: 'Business English I',            name_ar: 'الإنجليزية التجارية I',            type: 'lecture' },
        { code: 'BA106', name_en: 'Business Communication',        name_ar: 'التواصل التجاري',                  type: 'lecture' },
      ],
      'Spring 2025': [
        { code: 'BA111', name_en: 'Macroeconomics',                name_ar: 'الاقتصاد الكلي',                   type: 'lecture' },
        { code: 'BA112', name_en: 'Financial Accounting',          name_ar: 'المحاسبة المالية',                 type: 'lecture' },
        { code: 'BA113', name_en: 'Business Statistics',           name_ar: 'الإحصاء التجاري',                  type: 'lecture' },
        { code: 'BA114', name_en: 'Marketing Principles',          name_ar: 'مبادئ التسويق',                    type: 'lecture' },
        { code: 'BA115', name_en: 'Business English II',           name_ar: 'الإنجليزية التجارية II',           type: 'lecture' },
        { code: 'BA116', name_en: 'Organizational Behavior',       name_ar: 'السلوك التنظيمي',                  type: 'lecture' },
      ],
      'Fall 2025': [
        { code: 'BA201', name_en: 'Cost Accounting',               name_ar: 'محاسبة التكاليف',                  type: 'lecture' },
        { code: 'BA202', name_en: 'Business Finance',              name_ar: 'التمويل التجاري',                  type: 'lecture' },
        { code: 'BA203', name_en: 'Human Resource Management',     name_ar: 'إدارة الموارد البشرية',            type: 'lecture' },
        { code: 'BA204', name_en: 'Operations Management',         name_ar: 'إدارة العمليات',                   type: 'lecture' },
        { code: 'BA205', name_en: 'Business Law',                  name_ar: 'القانون التجاري',                  type: 'lecture' },
        { code: 'BA206', name_en: 'Research Methods',              name_ar: 'مناهج البحث',                      type: 'lecture' },
      ],
      'Spring 2026': [
        { code: 'BA211', name_en: 'Financial Management',          name_ar: 'الإدارة المالية',                  type: 'lecture' },
        { code: 'BA212', name_en: 'Strategic Marketing',           name_ar: 'التسويق الاستراتيجي',              type: 'lecture' },
        { code: 'BA213', name_en: 'Entrepreneurship',              name_ar: 'ريادة الأعمال',                    type: 'lecture' },
        { code: 'BA214', name_en: 'Supply Chain Management',       name_ar: 'إدارة سلسلة التوريد',              type: 'lecture' },
        { code: 'BA215', name_en: 'International Business',        name_ar: 'الأعمال الدولية',                  type: 'lecture' },
        { code: 'BA216', name_en: 'E-Commerce',                    name_ar: 'التجارة الإلكترونية',              type: 'lecture' },
      ],
      'Fall 2026': [
        { code: 'BA301', name_en: 'Strategic Management',          name_ar: 'الإدارة الاستراتيجية',             type: 'lecture' },
        { code: 'BA302', name_en: 'Corporate Finance',             name_ar: 'تمويل الشركات',                    type: 'lecture' },
        { code: 'BA303', name_en: 'Digital Marketing',             name_ar: 'التسويق الرقمي',                   type: 'lecture' },
        { code: 'BA304', name_en: 'Leadership and Ethics',         name_ar: 'القيادة والأخلاقيات',              type: 'lecture' },
        { code: 'BA305', name_en: 'Business Analytics',            name_ar: 'تحليل الأعمال',                    type: 'lecture' },
        { code: 'BA306', name_en: 'Capstone Project I',            name_ar: 'مشروع التخرج I',                   type: 'lecture' },
      ],
      'Spring 2027': [
        { code: 'BA311', name_en: 'Risk Management',               name_ar: 'إدارة المخاطر',                    type: 'lecture' },
        { code: 'BA312', name_en: 'Investment Analysis',           name_ar: 'تحليل الاستثمار',                  type: 'lecture' },
        { code: 'BA313', name_en: 'Business Consulting',           name_ar: 'الاستشارات التجارية',              type: 'lecture' },
        { code: 'BA314', name_en: 'Global Business Strategy',      name_ar: 'استراتيجية الأعمال العالمية',      type: 'lecture' },
        { code: 'BA315', name_en: 'Capstone Project II',           name_ar: 'مشروع التخرج II',                  type: 'lecture' },
        { code: 'BA316', name_en: 'Corporate Governance',          name_ar: 'حوكمة الشركات',                    type: 'lecture' },
      ],
    },
  },
  ee: {
    semesters: {
      'Fall 2024': [
        { code: 'EE101', name_en: 'Introduction to Electrical Engineering', name_ar: 'مقدمة في الهندسة الكهربائية', type: 'lecture' },
        { code: 'EE102', name_en: 'Physics I (Mechanics)',          name_ar: 'الفيزياء I (الميكانيكا)',           type: 'lecture' },
        { code: 'EE103', name_en: 'Calculus I',                    name_ar: 'حساب التفاضل والتكامل I',           type: 'lecture' },
        { code: 'EE104', name_en: 'Engineering Drawing',           name_ar: 'الرسم الهندسي',                    type: 'lecture' },
        { code: 'EE105', name_en: 'Chemistry for Engineers',       name_ar: 'الكيمياء للمهندسين',               type: 'lecture' },
        { code: 'EE106', name_en: 'English for Engineers I',       name_ar: 'الإنجليزية للمهندسين I',           type: 'lecture' },
      ],
      'Spring 2025': [
        { code: 'EE111', name_en: 'Physics II (Electromagnetism)', name_ar: 'الفيزياء II (الكهرومغناطيسية)',    type: 'lecture' },
        { code: 'EE112', name_en: 'Calculus II',                   name_ar: 'حساب التفاضل والتكامل II',         type: 'lecture' },
        { code: 'EE113', name_en: 'Circuit Theory I',              name_ar: 'نظرية الدوائر I',                  type: 'lab'     },
        { code: 'EE114', name_en: 'Programming for Engineers',     name_ar: 'البرمجة للمهندسين',                type: 'lab'     },
        { code: 'EE115', name_en: 'Linear Algebra',                name_ar: 'الجبر الخطي',                      type: 'lecture' },
        { code: 'EE116', name_en: 'English for Engineers II',      name_ar: 'الإنجليزية للمهندسين II',          type: 'lecture' },
      ],
      'Fall 2025': [
        { code: 'EE201', name_en: 'Circuit Theory II',             name_ar: 'نظرية الدوائر II',                 type: 'lab'     },
        { code: 'EE202', name_en: 'Electronics I',                 name_ar: 'الإلكترونيات I',                   type: 'lab'     },
        { code: 'EE203', name_en: 'Signals and Systems',           name_ar: 'الإشارات والأنظمة',                type: 'lecture' },
        { code: 'EE204', name_en: 'Electromagnetic Fields',        name_ar: 'الحقول الكهرومغناطيسية',           type: 'lecture' },
        { code: 'EE205', name_en: 'Digital Electronics',           name_ar: 'الإلكترونيات الرقمية',             type: 'lab'     },
        { code: 'EE206', name_en: 'Differential Equations',        name_ar: 'المعادلات التفاضلية',              type: 'lecture' },
      ],
      'Spring 2026': [
        { code: 'EE211', name_en: 'Electronics II',                name_ar: 'الإلكترونيات II',                  type: 'lab'     },
        { code: 'EE212', name_en: 'Control Systems',               name_ar: 'أنظمة التحكم',                     type: 'lecture' },
        { code: 'EE213', name_en: 'Power Systems I',               name_ar: 'أنظمة الطاقة I',                   type: 'lecture' },
        { code: 'EE214', name_en: 'Communication Systems',         name_ar: 'أنظمة الاتصالات',                  type: 'lecture' },
        { code: 'EE215', name_en: 'Microprocessors',               name_ar: 'المعالجات الدقيقة',                type: 'lab'     },
        { code: 'EE216', name_en: 'Engineering Statistics',        name_ar: 'الإحصاء الهندسي',                  type: 'lecture' },
      ],
      'Fall 2026': [
        { code: 'EE301', name_en: 'Power Electronics',             name_ar: 'إلكترونيات الطاقة',                type: 'lab'     },
        { code: 'EE302', name_en: 'Digital Signal Processing',     name_ar: 'معالجة الإشارات الرقمية',          type: 'lecture' },
        { code: 'EE303', name_en: 'Renewable Energy Systems',      name_ar: 'أنظمة الطاقة المتجددة',            type: 'lecture' },
        { code: 'EE304', name_en: 'Embedded Systems',              name_ar: 'الأنظمة المدمجة',                  type: 'lab'     },
        { code: 'EE305', name_en: 'High Voltage Engineering',      name_ar: 'هندسة الجهد العالي',               type: 'lecture' },
        { code: 'EE306', name_en: 'Senior Project I',              name_ar: 'مشروع التخرج I',                   type: 'lecture' },
      ],
      'Spring 2027': [
        { code: 'EE311', name_en: 'Electric Machines',             name_ar: 'الآلات الكهربائية',                type: 'lab'     },
        { code: 'EE312', name_en: 'VLSI Design',                   name_ar: 'تصميم الدوائر المتكاملة',          type: 'lecture' },
        { code: 'EE313', name_en: 'Wireless Communications',       name_ar: 'الاتصالات اللاسلكية',              type: 'lecture' },
        { code: 'EE314', name_en: 'Smart Grid Technology',         name_ar: 'تقنية الشبكة الكهربائية الذكية',  type: 'lecture' },
        { code: 'EE315', name_en: 'Senior Project II',             name_ar: 'مشروع التخرج II',                  type: 'lecture' },
        { code: 'EE316', name_en: 'Engineering Ethics',            name_ar: 'أخلاقيات الهندسة',                 type: 'lecture' },
      ],
    },
  },
  me: {
    semesters: {
      'Fall 2024': [
        { code: 'ME101', name_en: 'Introduction to Mechanical Engineering', name_ar: 'مقدمة في الهندسة الميكانيكية', type: 'lecture' },
        { code: 'ME102', name_en: 'Engineering Physics I',         name_ar: 'الفيزياء الهندسية I',               type: 'lecture' },
        { code: 'ME103', name_en: 'Calculus I',                    name_ar: 'حساب التفاضل والتكامل I',           type: 'lecture' },
        { code: 'ME104', name_en: 'Engineering Drawing and CAD',   name_ar: 'الرسم الهندسي وCAD',                type: 'lab'     },
        { code: 'ME105', name_en: 'Engineering Chemistry',         name_ar: 'الكيمياء الهندسية',                 type: 'lecture' },
        { code: 'ME106', name_en: 'English for Engineers I',       name_ar: 'الإنجليزية للمهندسين I',           type: 'lecture' },
      ],
      'Spring 2025': [
        { code: 'ME111', name_en: 'Engineering Physics II',        name_ar: 'الفيزياء الهندسية II',              type: 'lecture' },
        { code: 'ME112', name_en: 'Calculus II',                   name_ar: 'حساب التفاضل والتكامل II',         type: 'lecture' },
        { code: 'ME113', name_en: 'Materials Science',             name_ar: 'علم المواد',                       type: 'lecture' },
        { code: 'ME114', name_en: 'Programming for ME',            name_ar: 'البرمجة للمهندسين الميكانيكيين',   type: 'lab'     },
        { code: 'ME115', name_en: 'Linear Algebra',                name_ar: 'الجبر الخطي',                      type: 'lecture' },
        { code: 'ME116', name_en: 'English for Engineers II',      name_ar: 'الإنجليزية للمهندسين II',          type: 'lecture' },
      ],
      'Fall 2025': [
        { code: 'ME201', name_en: 'Engineering Statics',           name_ar: 'ستاتيكا الهندسة',                  type: 'lecture' },
        { code: 'ME202', name_en: 'Engineering Dynamics',          name_ar: 'ديناميكا الهندسة',                 type: 'lecture' },
        { code: 'ME203', name_en: 'Thermodynamics I',              name_ar: 'الديناميكا الحرارية I',            type: 'lecture' },
        { code: 'ME204', name_en: 'Manufacturing Processes',       name_ar: 'عمليات التصنيع',                   type: 'lab'     },
        { code: 'ME205', name_en: 'Fluid Mechanics',               name_ar: 'ميكانيكا الموائع',                 type: 'lecture' },
        { code: 'ME206', name_en: 'Differential Equations',        name_ar: 'المعادلات التفاضلية',              type: 'lecture' },
      ],
      'Spring 2026': [
        { code: 'ME211', name_en: 'Mechanics of Materials',        name_ar: 'ميكانيكا المواد',                  type: 'lecture' },
        { code: 'ME212', name_en: 'Thermodynamics II',             name_ar: 'الديناميكا الحرارية II',           type: 'lecture' },
        { code: 'ME213', name_en: 'Heat Transfer',                 name_ar: 'انتقال الحرارة',                   type: 'lecture' },
        { code: 'ME214', name_en: 'Machine Design',                name_ar: 'تصميم الآلات',                     type: 'lecture' },
        { code: 'ME215', name_en: 'Control Systems',               name_ar: 'أنظمة التحكم',                     type: 'lecture' },
        { code: 'ME216', name_en: 'Numerical Methods',             name_ar: 'الأساليب العددية',                 type: 'lecture' },
      ],
      'Fall 2026': [
        { code: 'ME301', name_en: 'HVAC Systems',                  name_ar: 'أنظمة التدفئة والتهوية وتكييف الهواء', type: 'lecture' },
        { code: 'ME302', name_en: 'Robotics and Automation',       name_ar: 'الروبوتات والأتمتة',               type: 'lab'     },
        { code: 'ME303', name_en: 'Finite Element Analysis',       name_ar: 'تحليل العناصر المحدودة',           type: 'lecture' },
        { code: 'ME304', name_en: 'Renewable Energy Systems',      name_ar: 'أنظمة الطاقة المتجددة',            type: 'lecture' },
        { code: 'ME305', name_en: 'Quality Control',               name_ar: 'مراقبة الجودة',                    type: 'lecture' },
        { code: 'ME306', name_en: 'Senior Project I',              name_ar: 'مشروع التخرج I',                   type: 'lecture' },
      ],
      'Spring 2027': [
        { code: 'ME311', name_en: 'Automotive Engineering',        name_ar: 'هندسة السيارات',                   type: 'lecture' },
        { code: 'ME312', name_en: 'Advanced Manufacturing',        name_ar: 'التصنيع المتقدم',                  type: 'lab'     },
        { code: 'ME313', name_en: 'Aerospace Fundamentals',        name_ar: 'أساسيات الهندسة الفضائية',         type: 'lecture' },
        { code: 'ME314', name_en: 'Energy Systems Engineering',    name_ar: 'هندسة أنظمة الطاقة',              type: 'lecture' },
        { code: 'ME315', name_en: 'Senior Project II',             name_ar: 'مشروع التخرج II',                  type: 'lecture' },
        { code: 'ME316', name_en: 'Engineering Ethics',            name_ar: 'أخلاقيات الهندسة',                 type: 'lecture' },
      ],
    },
  },
};

function main() {
  if (process.env.ALLOW_DB_RESET !== 'true' && !process.argv.includes('--force')) {
    console.error('Refusing to reset the database. Set ALLOW_DB_RESET=true or pass --force to confirm this destructive local demo reset.');
    process.exit(1);
  }

  resetDatabase({ force: true });

  transaction(() => {
    // ── ROOMS ────────────────────────────────────────────────────────────────
    const B204  = insertRoom({ name: 'B204',  capacity: 60,  type: 'lecture',      equipment: ['projector', 'whiteboard'],                    status: 'available' });
    const B310  = insertRoom({ name: 'B310',  capacity: 45,  type: 'lecture',      equipment: ['projector', 'whiteboard'],                    status: 'available' });
    const B402  = insertRoom({ name: 'B402',  capacity: 50,  type: 'lecture',      equipment: ['projector', 'whiteboard'],                    status: 'available' });
    const C105  = insertRoom({ name: 'C105',  capacity: 60,  type: 'lecture',      equipment: ['whiteboard'],                                 status: 'available' });
    const C201  = insertRoom({ name: 'C201',  capacity: 55,  type: 'lecture',      equipment: ['projector', 'whiteboard'],                    status: 'available' });
    const A101  = insertRoom({ name: 'A101',  capacity: 200, type: 'amphitheater', equipment: ['projector', 'microphone', 'whiteboard'],      status: 'available' });
    const Lab3  = insertRoom({ name: 'Lab3',  capacity: 40,  type: 'lab',          equipment: ['computers', 'projector'],                     status: 'available' });
    const Lab5  = insertRoom({ name: 'Lab5',  capacity: 35,  type: 'lab',          equipment: ['computers', 'projector'],                     status: 'available' });
    const Lab7  = insertRoom({ name: 'Lab7',  capacity: 30,  type: 'lab',          equipment: ['computers', 'projector'],                     status: 'available' });
    const LabEE = insertRoom({ name: 'LabEE', capacity: 25,  type: 'lab',          equipment: ['oscilloscopes', 'power supplies', 'projector'], status: 'available' });
    const LabME = insertRoom({ name: 'LabME', capacity: 25,  type: 'lab',          equipment: ['CNC machines', 'projector'],                  status: 'available' });

    // ── USERS ────────────────────────────────────────────────────────────────
    const adminId = insertUser({ university_id: 'ADM-001', name_en: 'Admin User',        name_ar: 'المدير',          email: 'admin@lu.edu.lb',     role: 'admin',      department: 'cs', active: true });

    // CS
    const csI1 = insertUser({ university_id: 'INS-001', name_en: 'Dr. Sarah Mansour',  name_ar: 'د. سارة منصور',  email: 'instructor@lu.edu.lb', role: 'instructor', department: 'cs', active: true });
    const csI2 = insertUser({ university_id: 'INS-002', name_en: 'Dr. Lina Haddad',    name_ar: 'د. لينا حداد',   email: 'l.haddad@lu.edu.lb',   role: 'instructor', department: 'cs', active: true });
    // IT
    const itI1 = insertUser({ university_id: 'INS-003', name_en: 'Dr. Karim Nassar',   name_ar: 'د. كريم نصار',   email: 'k.nassar@lu.edu.lb',   role: 'instructor', department: 'it', active: true });
    const itI2 = insertUser({ university_id: 'INS-004', name_en: 'Dr. Rania Khalil',   name_ar: 'د. رانيا خليل',  email: 'r.khalil@lu.edu.lb',   role: 'instructor', department: 'it', active: true });
    // BA
    const baI1 = insertUser({ university_id: 'INS-005', name_en: 'Dr. Omar Fayyad',    name_ar: 'د. عمر فياض',    email: 'o.fayyad@lu.edu.lb',   role: 'instructor', department: 'ba', active: true });
    const baI2 = insertUser({ university_id: 'INS-006', name_en: 'Dr. Maya Saad',      name_ar: 'د. مايا سعد',    email: 'm.saad@lu.edu.lb',     role: 'instructor', department: 'ba', active: true });
    // EE
    const eeI1 = insertUser({ university_id: 'INS-007', name_en: 'Dr. Fadi Rahhal',    name_ar: 'د. فادي رحال',   email: 'f.rahhal@lu.edu.lb',   role: 'instructor', department: 'ee', active: true });
    const eeI2 = insertUser({ university_id: 'INS-008', name_en: 'Dr. Nour Haydar',    name_ar: 'د. نور حيدر',    email: 'n.haydar@lu.edu.lb',   role: 'instructor', department: 'ee', active: true });
    // ME
    const meI1 = insertUser({ university_id: 'INS-009', name_en: 'Dr. Tarek Barakat',  name_ar: 'د. طارق بركات',  email: 't.barakat@lu.edu.lb',  role: 'instructor', department: 'me', active: true });
    const meI2 = insertUser({ university_id: 'INS-010', name_en: 'Dr. Joumana Zein',   name_ar: 'د. جومانة زين',  email: 'j.zein@lu.edu.lb',     role: 'instructor', department: 'me', active: true });

    // Students (demo credentials preserved)
    const csS1 = insertUser({ university_id: '2024-0142', name_en: 'Ahmad Hassan',  name_ar: 'أحمد حسن',   email: 'student@lu.edu.lb',       role: 'student', department: 'cs', active: true });
    const csS2 = insertUser({ university_id: '2024-0188', name_en: 'Lina Karam',    name_ar: 'لينا كرم',   email: 'lina.karam@lu.edu.lb',    role: 'student', department: 'cs', active: true });
    const itS1 = insertUser({ university_id: '2024-0201', name_en: 'Samer Khalil',  name_ar: 'سامر خليل',  email: 's.khalil@lu.edu.lb',      role: 'student', department: 'it', active: true });
    const baS1 = insertUser({ university_id: '2024-0215', name_en: 'Nadia Mrad',    name_ar: 'نادية مراد', email: 'n.mrad@lu.edu.lb',        role: 'student', department: 'ba', active: true });
    const eeS1 = insertUser({ university_id: '2024-0230', name_en: 'Ziad Tabbara',  name_ar: 'زياد طبارة', email: 'z.tabbara@lu.edu.lb',     role: 'student', department: 'ee', active: true });
    const meS1 = insertUser({ university_id: '2024-0245', name_en: 'Hana Farhat',   name_ar: 'هناء فرحات', email: 'h.farhat@lu.edu.lb',      role: 'student', department: 'me', active: true });

    // ── INSTRUCTORS MAP per dept ──────────────────────────────────────────────
    const deptInstructors = { cs: [csI1, csI2], it: [itI1, itI2], ba: [baI1, baI2], ee: [eeI1, eeI2], me: [meI1, meI2] };

    // Lab room pools per dept (lecture rooms shared via round-robin)
    const deptLabRooms    = { cs: [Lab3, Lab5], it: [Lab5, Lab7], ba: [Lab3], ee: [LabEE], me: [LabME] };
    const lectureRooms    = [B204, B310, B402, C105, C201];

    // ── INSERT ALL COURSES + SECTIONS ─────────────────────────────────────────
    const insertSectionStmt = db.prepare(`
      INSERT INTO course_sections (course_id, section, instructor_id, room_id, capacity, semester, day, start_time, end_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const demoSections = {}; // CS Fall 2026 section ids for demo data below
    let lectureRoomCursor = 0;

    for (const [dept, data] of Object.entries(CURRICULUM)) {
      const instructors = deptInstructors[dept];
      const labRooms    = deptLabRooms[dept];
      let labCursor     = 0;

      for (const [semester, courses] of Object.entries(data.semesters)) {
        courses.forEach((course, i) => {
          const slot       = SLOTS[i];
          const instructor = instructors[i % 2];

          let roomId;
          if (course.type === 'lecture') {
            roomId = lectureRooms[lectureRoomCursor % lectureRooms.length];
            lectureRoomCursor++;
          } else {
            roomId = labRooms[labCursor % labRooms.length];
            labCursor++;
          }

          const courseId  = insertCourse({ code: course.code, name_en: course.name_en, name_ar: course.name_ar, credits: 5, department: dept, room_type_required: course.type, active: true });
          const sectionId = insertSectionStmt.run(courseId, 'A', instructor, roomId, course.type === 'lecture' ? 45 : 30, semester, slot.day, slot.start, slot.end).lastInsertRowid;

          if (dept === 'cs' && semester === 'Fall 2026') {
            demoSections[course.code] = { sectionId, courseId };
          }
        });
      }
    }

    // ── DEMO REGISTRATIONS (CS Year 3 Semester 1 — Fall 2026) ─────────────────
    const register = db.prepare('INSERT INTO registrations (student_id, section_id, status) VALUES (?, ?, ?)');
    ['CS301', 'CS302', 'CS303', 'CS304', 'CS305', 'CS306'].forEach(code => {
      register.run(csS1, demoSections[code].sectionId, 'registered');
    });
    ['CS301', 'CS302', 'CS303', 'CS304', 'CS305', 'CS306'].forEach(code => {
      register.run(csS2, demoSections[code].sectionId, 'registered');
    });

    // ── DEMO ATTENDANCE ────────────────────────────────────────────────────────
    const attend = db.prepare('INSERT INTO attendance (section_id, student_id, date, status) VALUES (?, ?, ?, ?)');
    attend.run(demoSections['CS301'].sectionId, csS1, '2026-09-01', 'present');
    attend.run(demoSections['CS302'].sectionId, csS1, '2026-09-02', 'present');
    attend.run(demoSections['CS303'].sectionId, csS1, '2026-09-03', 'absent');
    attend.run(demoSections['CS301'].sectionId, csS2, '2026-09-01', 'present');
    attend.run(demoSections['CS302'].sectionId, csS2, '2026-09-02', 'excused');

    // ── DEMO FEEDBACK ──────────────────────────────────────────────────────────
    db.prepare(`INSERT INTO feedback (student_id, section_id, course_rating, instructor_rating, comment, anonymous) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(csS1, demoSections['CS301'].sectionId, 5, 5, 'Excellent course content and well-structured lectures.', 1);

    // ── DEMO ANNOUNCEMENTS ────────────────────────────────────────────────────
    db.prepare(`INSERT INTO announcements (created_by, course_id, target_role, title, body, publish_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(csI1, demoSections['CS301'].courseId, 'student', 'Welcome to Fall 2026 — CS Year 3', 'Course schedules for Fall 2026 are now live. All registered sections are confirmed.', '2026-08-25', 'published');

    db.prepare(`INSERT INTO announcements (created_by, course_id, target_role, title, body, publish_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(adminId, null, 'all', 'Registration Period Open', 'Course registration for Fall 2026 is open. Each semester carries 30 credits (6 courses × 5 credits).', '2026-08-20', 'published');

    // ── DEMO EVENT ────────────────────────────────────────────────────────────
    db.prepare(`INSERT INTO events (created_by, course_id, room_id, title, type, event_date, start_time, duration_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(csI1, demoSections['CS301'].courseId, B204, 'ML Midterm Exam', 'exam', '2026-10-15', '10:00', 90);

    // ── DEMO RESOURCE ─────────────────────────────────────────────────────────
    db.prepare(`INSERT INTO resources (instructor_id, section_id, title, type, file_name, file_path) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(csI1, demoSections['CS301'].sectionId, 'Chapter 1: Introduction to Machine Learning', 'lecture', 'ml-chapter-1.pdf', '/uploads/ml-chapter-1.pdf');

    // ── DEMO NOTIFICATIONS ────────────────────────────────────────────────────
    db.prepare(`INSERT INTO notifications (user_id, target_role, title, body, type) VALUES (?, ?, ?, ?, ?)`)
      .run(csS1, null, 'You are registered for 6 courses', 'Fall 2026 registration is complete — 30 credits total.', 'announcement');
    db.prepare(`INSERT INTO notifications (user_id, target_role, title, body, type) VALUES (?, ?, ?, ?, ?)`)
      .run(null, 'instructor', 'Fall 2026 sections assigned', 'Please review your assigned course sections in the portal.', 'system');

    // ── AUDIT LOG ─────────────────────────────────────────────────────────────
    db.prepare(`INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)`)
      .run(adminId, 'Database seeded', 'Full curriculum: 5 majors (cs, it, ba, ee, me) × 3 years × 2 semesters × 6 courses × 5 credits = 30 credits/semester, 180 courses total.');
  });

  console.log('Database seeded: 5 majors × 3 years × 2 semesters × 30 credits (6 courses × 5 cr) = 180 courses.');
  console.log('Demo credentials — password for all: password123');
  console.log('  student@lu.edu.lb      (CS student, registered Fall 2026)');
  console.log('  instructor@lu.edu.lb   (CS instructor)');
  console.log('  admin@lu.edu.lb        (admin)');
}

main();
