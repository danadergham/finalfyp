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
const studentHtmlPath = path.join(appRoot, 'public/student/index.html');
const instructorHtmlPath = path.join(appRoot, 'public/instructor/index.html');
const forbiddenLoginRedirects = [
  "window.location.href = 'index.html'",
  'window.location.href = "index.html"',
];

const invalidLoginRedirects = fs.existsSync(loginHtmlPath)
  ? forbiddenLoginRedirects.filter((redirect) => fs.readFileSync(loginHtmlPath, 'utf8').includes(redirect))
  : [];

const studentHtml = fs.existsSync(studentHtmlPath) ? fs.readFileSync(studentHtmlPath, 'utf8') : '';
const instructorHtml = fs.existsSync(instructorHtmlPath) ? fs.readFileSync(instructorHtmlPath, 'utf8') : '';
const feedbackTextUpdaterBody = studentHtml.match(/function\s+updateFbTxt\s*\([^)]*\)\s*{([\s\S]*?)^\s*}/m)?.[1] || '';
const feedbackTextUpdaterRerenders = /\brender\s*\(/.test(feedbackTextUpdaterBody);
const studentScheduleViolations = [
  ['Missing student schedule view setter.', /function\s+setScheduleView\s*\(/.test(studentHtml)],
  ['Missing student TXT schedule exporter.', /function\s+exportScheduleText\s*\(/.test(studentHtml)],
  ['Student Daily schedule button is not wired.', /onclick="setScheduleView\('daily'\)"/.test(studentHtml)],
  ['Student Export schedule button is not wired.', /onclick="exportScheduleText\(\)"/.test(studentHtml)],
].filter(([, valid]) => !valid).map(([message]) => message);

const instructorMainContentCss = instructorHtml.match(/\.main-content\s*{([\s\S]*?)}/)?.[1] || '';
const instructorDashboardGridCss = instructorHtml.match(/\.dashboard-grid\s*{([\s\S]*?)}/)?.[1] || '';
const instructorLayoutViolations = [
  ['Instructor main content must allow vertical scrolling instead of clipping cards.', !/overflow\s*:\s*hidden\s*;/.test(instructorMainContentCss)],
  ['Instructor dashboard grid must not clip lower cards.', !/overflow\s*:\s*hidden\s*;/.test(instructorDashboardGridCss)],
].filter(([, valid]) => !valid).map(([message]) => message);

if (missing.length > 0) {
  console.error(`Missing required static files:\n${missing.join('\n')}`);
  process.exit(1);
}

if (invalidLoginRedirects.length > 0) {
  console.error(`Forbidden legacy login redirect found:\n${invalidLoginRedirects.join('\n')}`);
  process.exit(1);
}

if (feedbackTextUpdaterRerenders) {
  console.error('Feedback comment typing must not trigger a full render because it replaces the textarea and drops focus.');
  process.exit(1);
}

if (studentScheduleViolations.length > 0 || instructorLayoutViolations.length > 0) {
  console.error([
    ...studentScheduleViolations,
    ...instructorLayoutViolations,
  ].join('\n'));
  process.exit(1);
}

console.log('Static HTML structure is valid.');
