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

const loginHtmlPath = path.join(appRoot, 'public/login.html');
const forbiddenLoginRedirects = [
  "window.location.href = 'index.html'",
  'window.location.href = "index.html"',
];

const invalidLoginRedirects = fs.existsSync(loginHtmlPath)
  ? forbiddenLoginRedirects.filter((redirect) => fs.readFileSync(loginHtmlPath, 'utf8').includes(redirect))
  : [];

if (missing.length > 0) {
  console.error(`Missing required static files:\n${missing.join('\n')}`);
  process.exit(1);
}

if (invalidLoginRedirects.length > 0) {
  console.error(`Forbidden legacy login redirect found:\n${invalidLoginRedirects.join('\n')}`);
  process.exit(1);
}

console.log('Static HTML structure is valid.');
