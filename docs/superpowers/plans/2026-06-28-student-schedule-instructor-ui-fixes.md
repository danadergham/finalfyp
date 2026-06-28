# Student Schedule and Instructor UI Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make student schedule Daily/Export controls functional and prevent instructor dashboard cards from being clipped.

**Architecture:** Keep the current static HTML/vanilla JavaScript rendering pattern. Add small state and helper functions for schedule view/export behavior, and adjust dashboard scrolling at the layout boundary rather than changing card content.

**Tech Stack:** Static HTML, CSS, vanilla JavaScript, Node static regression script (`server/scripts/check-static.js`).

---

## File Structure

- Modify `app/server/scripts/check-static.js`: add regression checks for schedule handlers and instructor dashboard clipping.
- Modify `app/public/student/index.html`: add schedule view state, weekly/daily rendering, and `.txt` export.
- Modify `app/public/instructor/index.html`: allow the main dashboard area to scroll and prevent dashboard grid clipping.

### Task 1: Add failing static regression checks

**Files:**
- Modify: `app/server/scripts/check-static.js`

- [ ] **Step 1: Add checks for missing behavior**

Add checks that fail unless:
- student HTML defines `function setScheduleView(`
- student HTML defines `function exportScheduleText(`
- student HTML uses `onclick="setScheduleView('daily')"`
- student HTML uses `onclick="exportScheduleText()"`
- instructor `.main-content` does not use `overflow: hidden`
- instructor `.dashboard-grid` does not use `overflow: hidden`

- [ ] **Step 2: Run the static check and verify it fails**

Run: `npm run check:static`

Expected: FAIL with messages about missing schedule handlers and clipped instructor dashboard layout.

### Task 2: Implement student schedule weekly/daily/export behavior

**Files:**
- Modify: `app/public/student/index.html`

- [ ] **Step 1: Add schedule view state**

Add `scheduleView: 'weekly'` to the `state` object.

- [ ] **Step 2: Add schedule helpers**

Add helper functions:

```js
function getScheduleDaysForView() {
  if (state.scheduleView === 'daily') {
    const dayKey = ['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()];
    return ['mon','tue','wed','thu','fri'].includes(dayKey) ? [dayKey] : [];
  }
  return ['mon','tue','wed','thu','fri'];
}

function setScheduleView(view) {
  state.scheduleView = view === 'daily' ? 'daily' : 'weekly';
  render();
}

function exportScheduleText() {
  const lines = ['LU Scheduler - Weekly Schedule', ''];
  ['mon','tue','wed','thu','fri'].forEach(day => {
    lines.push(t(day));
    const classes = SCHED[day] || [];
    if (classes.length === 0) {
      lines.push(`- ${t('noClass')}`);
    } else {
      classes.forEach(cls => {
        const course = gc(cls.id);
        lines.push(`- ${cls.s}-${cls.e} ${cls.id} ${course?.name || ''} (${cls.r})`);
      });
    }
    lines.push('');
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'student-schedule.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 3: Wire schedule buttons**

Update Weekly/Daily buttons to call `setScheduleView('weekly')` and `setScheduleView('daily')`; update Export buttons to call `exportScheduleText()`.

- [ ] **Step 4: Render daily schedule**

Render `getScheduleDaysForView()` instead of hard-coded weekdays. For daily mode with no current weekday classes, show `t('noClass')`.

### Task 3: Fix instructor dashboard card clipping

**Files:**
- Modify: `app/public/instructor/index.html`

- [ ] **Step 1: Allow dashboard scrolling**

Change `.main-content` from `overflow: hidden` to `overflow-y: auto; overflow-x: hidden;`.

- [ ] **Step 2: Prevent grid clipping**

Change `.dashboard-grid` from `overflow: hidden` to `overflow: visible;` and replace fixed row sizing with `grid-auto-rows: minmax(0, auto);` so cards can occupy their natural height.

### Task 4: Verify

**Files:**
- No additional edits expected.

- [ ] **Step 1: Run static regression checks**

Run: `npm run check:static`

Expected: PASS with `Static HTML structure is valid.`

- [ ] **Step 2: Run existing quality checks**

Run: `npm run lint` and `npm run build`.

Expected: Document current repository failures if unrelated to these changes.

## Self-Review

- Spec coverage: covers student Daily, student `.txt` export, instructor clipped cards, and regression checks.
- Placeholder scan: no TBD/TODO placeholders remain.
- Scope: focused on two UI defects in static pages plus regression checks.
