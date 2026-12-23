# T01 · Server and read-only grid

Depends on: —

## Goal

Start the server and show the full student × practice grid with the correct status in every cell, computed from `data/lliuraments.json`. Nothing can be edited yet.

## Context

This is the first feature of the build order in `PLAN.md` (section 5, feature 1). It establishes the server, the data endpoint, the pure logic module, and the page that renders the grid. Later tasks add editing on top of this read-only grid.

The data model is the single file `data/lliuraments.json` with three sibling arrays: `practices`, `students`, and `deliveries`. A delivery is identified by the pair `(studentId, practiceId)` and has no `id` of its own.

## Do not

- Do not add any write endpoint (`POST`, `PUT`, `DELETE`); editing belongs to later tasks.
- Do not add forms, buttons, or dialogs to the page; the grid is read-only in this task.
- Do not add any dependency; use only Node built-in modules and the browser.
- Do not create web files at the repository root; all web files live in `webs/`.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server:** `server.js` exports `createServer(dataFile)`, which returns the server without listening; it listens only when run directly, on the `PORT` environment variable or port 3000, with `data/lliuraments.json`. The only route in this task is `GET /api/data`, which responds `200` with the body `{ "practices": [...], "students": [...], "deliveries": [...] }`, the whole snapshot. There are no write routes, so there is no request body to validate and no id in any path; an unknown path responds `404` with the body `{ "error": "not found" }`.

2. **Logic:** `webs/lliuraments.js` exports the pure functions this task needs, with no DOM, no `fetch`, and no Node APIs:
   - `statusOf(delivery, practice)` — returns `"on-time"` when `delivery.date <= practice.dueDate`, `"late"` when `delivery.date > practice.dueDate`, and `"pending"` when there is no delivery for the pair. Dates are compared as UTC midnights built from the parsed `YYYY-MM-DD`, never with `new Date(str)`.
   - `daysLeft(practice, today)` — returns the integer number of days from `today` to `practice.dueDate`, computed as UTC midnights; negative when the due date has passed, zero when it is today.
   - `nextId(list)` — returns `max(id) + 1` over the list, or `1` when the list is empty.
   - `buildViewModel(data)` — returns the grid model: one row per student and one column per practice, each cell carrying its status, plus the per-student totals and the per-practice percentage. A practice with no deliveries yields `rate: 0`, not `NaN`.

3. **Page:** `webs/index.html` shows a real `<table>` with a `<caption>`, a `<thead>` with one `<th scope="col">` per practice, a `<th scope="row">` per student, and a `<tfoot>` with the per-student totals. Every cell is a `<button>` that is not editable and shows the status as text and colour: `Lliurat` (green), `Tard` (amber), or `Pendent` (gray). The page header is an `<h1>` with the application name `Lliuraments`. While the data is loading the page shows `Carregant dades...`, and if the data cannot be loaded it shows `No s'han pogut carregar les dades.`. There are no forms and no editing controls.

4. **Tests:** `npm test` passes. `tests/lliuraments.test.mjs` covers `statusOf` (on-time, late, pending, the exact due-date boundary, a date one day past the due date, and an invalid `date` string), `daysLeft` (negative, zero, positive, and identical results at UTC+12 and UTC−5), `nextId` (empty list and a list with gaps), and `buildViewModel` (a late delivery is counted once in `late` and not in `onTime`; a practice with no deliveries yields `rate: 0`). `tests/api.test.mjs` starts `createServer` on port 0 with a temporary copy of the data and asserts that `GET /api/data` responds `200` with the three arrays, that an unknown path responds `404`, and that `GET /` and `/styles.css` respond `200` with the right `Content-Type`. No test modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `statusOf`, `daysLeft`, `nextId`, and `buildViewModel`, importing `webs/lliuraments.js` directly with `node:test` and `node:assert`.
- `tests/api.test.mjs` — API tests that start `createServer` on port 0 with a temporary copy of the data, make requests with `fetch`, and close the server when done.