import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionMiddleware } from './config/session.js';
import { attachCurrentUser, redirectIfAuthenticated, roleHome } from './middleware/auth.js';
import { requireRole } from './middleware/requireRole.js';
import { errorHandler } from './middleware/errorHandler.js';
import { httpError } from './utils/httpError.js';
import { sameOriginApiGuard } from './utils/sameOriginApiGuard.js';
import { authRouter } from './routes/auth.routes.js';
import { ocrRouter } from './routes/ocr.routes.js';
import { studentRouter } from './routes/student.routes.js';
import { instructorRouter } from './routes/instructor.routes.js';
import { adminRouter } from './routes/admin.routes.js';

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
app.use(sameOriginApiGuard);

app.get('/', (req, res) => {
  res.redirect(req.user ? roleHome(req.user.role) : '/login.html');
});

app.get('/login.html', redirectIfAuthenticated, (_req, res) => {
  res.sendFile(path.join(publicRoot, 'login.html'));
});

app.get('/register.html', redirectIfAuthenticated, (_req, res) => {
  res.sendFile(path.join(publicRoot, 'register.html'));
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
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/auth', authRouter);
app.use('/api/ocr', ocrRouter);
app.use('/api/student', requireRole('student'), studentRouter);
app.use('/api/instructor', requireRole('instructor'), instructorRouter);
app.use('/api/admin', requireRole('admin'), adminRouter);

app.use((_req, _res, next) => {
  next(httpError(404, 'NOT_FOUND', 'Route not found.'));
});

app.use(errorHandler);

app.listen(port, () => {
  console.log(`LU Scheduler server running at http://localhost:${port}`);
});
