# T05 · Manage practices

Depends on: T04

## Goal

Let the teacher add a practice (title + due date), edit an existing one, and delete one, and the grid gains, renames or loses that column, with the per-student totals and per-practice percentages recomputed.

## Context

This is the fifth feature of the build order in `PLAN.md` (section 5, feature 5). It builds on the read-only grid of T01, the delivery flows of T02 and T03, and student management in T04. A practice has an `id`, a `title`, and a required `dueDate` in `YYYY-MM-DD` format; deleting a practice also deletes every delivery whose `practiceId` is that practice.

## Do not

- Do not add forms or endpoints to manage students; that belongs to T04.
- Do not add group filtering, theme switching, or mobile/keyboard polish; that belongs to T06.
- Do not change the mark-and-correct behaviour of T02, the undo behaviour of T03, or the student-management behaviour of T04.
- Do not add any dependency; use only Node built-in modules and the browser.
- Do not create web files at the repository root; all web files live in `webs/`.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server:** `POST /api/practices` with the body `{ "title": "…", "dueDate": "YYYY-MM-DD" }` adds a practice with `nextId(practices)` and responds `200` with the full updated data. `PUT /api/practices/:id` with the body `{ "title": "…", "dueDate": "YYYY-MM-DD" }` updates that practice and responds `200` with the full updated data. `DELETE /api/practices/:id` removes the practice and every delivery whose `practiceId` is that id, and responds `200` with the full updated data. A missing or blank `title` responds `400` with the body `{ "error": "message" }`; a `dueDate` that is missing, blank, or not in `YYYY-MM-DD` format responds `400`; a malformed JSON body responds `400`. A `practiceId` that does not exist responds `404` with the body `{ "error": "not found" }`. Nothing changes on disk when the response is `400` or `404`.

2. **Logic:** `webs/lliuraments.js` exports the pure functions this task needs, with no DOM, no `fetch`, and no Node APIs:
   - `validatePractice(body)` — returns `{ ok: true, title, dueDate }` when `body.title` is a non-blank string and `body.dueDate` is a non-blank string in `YYYY-MM-DD` format; otherwise returns `{ ok: false, error }`.
   - `addPractice(data, title, dueDate)` — returns the new data with the practice appended using `nextId(data.practices)`; it does not mutate the input.
   - `updatePractice(data, id, title, dueDate)` — returns the new data with the matching practice's `title` and `dueDate` replaced; when the id does not exist it returns the data unchanged; it does not mutate the input.
   - `removePractice(data, id)` — returns the new data with the practice removed and every delivery whose `practiceId` is that id removed; it does not mutate the input.

3. **Page:** the page shows a `Afegeix pràctica` button. It opens a dialog titled `Nova pràctica` with a `Títol` field, a `Data límit` field using a native date picker (`<input type="date">`), a `Desa` button, and a `Cancel·la` button. Each practice column has an `Edita` button that opens a dialog titled `Edita pràctica` with the same fields and buttons, and an `Elimina` button that opens a confirmation dialog naming the practice, for example `Eliminar Pràctica 1?`. The confirmation dialog has an `Eliminar` button and a `Cancel·la` button. After saving, the grid gains or renames the column immediately without reloading the page. After confirming deletion, the column and that practice's deliveries disappear from the per-student totals and per-practice percentages immediately. If the server does not respond or returns an error, the page shows `No s'ha pogut desar la pràctica.` for save operations or `No s'ha pogut eliminar la pràctica.` for deletion, and leaves the grid unchanged.

4. **Tests:** `npm test` passes. `tests/lliuraments.test.mjs` covers `validatePractice` (a valid title and due date, a missing or blank title, and a missing, blank, or wrong-format due date), `addPractice` (appending with the next id without mutating the input), `updatePractice` (replacing an existing practice and leaving the data unchanged when the id does not exist), and `removePractice` (removing the practice and its deliveries without mutating the input). `tests/api.test.mjs` starts `createServer` on port 0 with a temporary copy of the data and covers `POST /api/practices`, `PUT /api/practices/:id`, and `DELETE /api/practices/:id`: the happy paths responding `200` with the full updated data, `400` on a missing or blank title, a missing, blank, or wrong-format due date, and a malformed body, `404` on a `practiceId` that does not exist, and cascade deletion of that practice's deliveries. No test modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `validatePractice`, `addPractice`, `updatePractice`, and `removePractice`, importing `webs/lliuraments.js` directly with `node:test` and `node:assert`.
- `tests/api.test.mjs` — API tests for `POST /api/practices`, `PUT /api/practices/:id`, and `DELETE /api/practices/:id`, starting `createServer` on port 0 with a temporary copy of the data, making requests with `fetch`, and closing the server when done.