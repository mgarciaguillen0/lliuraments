# T04 · Manage students

Depends on: T03

## Goal

Let the teacher add a student (name + group), edit an existing one, and delete one, and the grid gains, renames or loses that row immediately, with that student's deliveries removed from the totals.

## Context

This is the fourth feature of the build order in `PLAN.md` (section 5, feature 4). It builds on the read-only grid of T01 and the delivery flows of T02 and T03. A student has an `id`, a `name`, and a free-text `group`; deleting a student also deletes every delivery whose `studentId` is that student.

## Do not

- Do not add forms or endpoints to manage practices; that belongs to T05.
- Do not add group filtering, theme switching, or mobile/keyboard polish; that belongs to T06.
- Do not change the mark-and-correct behaviour of T02 or the undo behaviour of T03.
- Do not add any dependency; use only Node built-in modules and the browser.
- Do not create web files at the repository root; all web files live in `webs/`.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server:** `POST /api/students` with the body `{ "name": "…", "group": "…" }` adds a student with `nextId(students)` and responds `200` with the full updated data. `PUT /api/students/:id` with the body `{ "name": "…", "group": "…" }` updates that student and responds `200` with the full updated data. `DELETE /api/students/:id` removes the student and every delivery whose `studentId` is that id, and responds `200` with the full updated data. A missing or blank `name` responds `400` with the body `{ "error": "message" }`; a `group` longer than 40 characters responds `400`; a malformed JSON body responds `400`. A `studentId` that does not exist responds `404` with the body `{ "error": "not found" }`. Nothing changes on disk when the response is `400` or `404`.

2. **Logic:** `webs/lliuraments.js` exports the pure functions this task needs, with no DOM, no `fetch`, and no Node APIs:
   - `validateStudent(body)` — returns `{ ok: true, name, group }` when `body.name` is a non-blank string and `body.group` is either absent or a string no longer than 40 characters, using `""` when `group` is absent; otherwise returns `{ ok: false, error }`.
   - `addStudent(data, name, group)` — returns the new data with the student appended using `nextId(data.students)`; it does not mutate the input.
   - `updateStudent(data, id, name, group)` — returns the new data with the matching student's `name` and `group` replaced; when the id does not exist it returns the data unchanged; it does not mutate the input.
   - `removeStudent(data, id)` — returns the new data with the student removed and every delivery whose `studentId` is that id removed; it does not mutate the input.

3. **Page:** the page shows a `Afegeix estudiant` button. It opens a dialog titled `Nou estudiant` with a `Nom` field, a `Grup` field, a `Desa` button, and a `Cancel·la` button. Each student row has an `Edita` button that opens a dialog titled `Edita estudiant` with the same fields and buttons, and an `Elimina` button that opens a confirmation dialog naming the student, for example `Eliminar Ada Lovelace?`. The confirmation dialog has an `Eliminar` button and a `Cancel·la` button. After saving, the grid gains or renames the row immediately without reloading the page. After confirming deletion, the row and that student's deliveries disappear from the totals immediately. If the server does not respond or returns an error, the page shows `No s'ha pogut desar l'estudiant.` for save operations or `No s'ha pogut eliminar l'estudiant.` for deletion, and leaves the grid unchanged.

4. **Tests:** `npm test` passes. `tests/lliuraments.test.mjs` covers `validateStudent` (a valid name and group, a missing or blank name, and a group longer than 40 characters), `addStudent` (appending with the next id without mutating the input), `updateStudent` (replacing an existing student and leaving the data unchanged when the id does not exist), and `removeStudent` (removing the student and its deliveries without mutating the input). `tests/api.test.mjs` starts `createServer` on port 0 with a temporary copy of the data and covers `POST /api/students`, `PUT /api/students/:id`, and `DELETE /api/students/:id`: the happy paths responding `200` with the full updated data, `400` on a missing or blank name, a group longer than 40 characters, and a malformed body, `404` on a `studentId` that does not exist, and cascade deletion of that student's deliveries. No test modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `validateStudent`, `addStudent`, `updateStudent`, and `removeStudent`, importing `webs/lliuraments.js` directly with `node:test` and `node:assert`.
- `tests/api.test.mjs` — API tests for `POST /api/students`, `PUT /api/students/:id`, and `DELETE /api/students/:id`, starting `createServer` on port 0 with a temporary copy of the data, making requests with `fetch`, and closing the server when done.