# T02 · Mark and correct a delivery

Depends on: T01

## Goal

Let the teacher click any pending or filled cell, pick the submission date in a native date picker, and see the cell change colour and letter at once. The same dialog corrects the date later.

## Context

This is the second feature of the build order in `PLAN.md` (section 5, feature 2). It builds on the read-only grid of T01 and adds the first write operation: marking a delivery and correcting its date. A delivery is identified by the pair `(studentId, practiceId)` and has no `id` of its own.

## Do not

- Do not add an undo or delete action for a delivery; that belongs to T03.
- Do not add forms or endpoints to manage students or practices; that belongs to later tasks.
- Do not add any dependency; use only Node built-in modules and the browser.
- Do not create web files at the repository root; all web files live in `webs/`.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server:** `PUT /api/deliveries/:studentId/:practiceId` with the body `{ "date": "YYYY-MM-DD" }` marks the delivery and also corrects an existing date; it responds `200` with the full updated data. A body whose `date` is missing, blank, or not in `YYYY-MM-DD` format responds `400` with the body `{ "error": "message" }`. A `studentId` or `practiceId` that does not resolve responds `404` with the body `{ "error": "not found" }`. Nothing changes on disk when the response is `400` or `404`.

2. **Logic:** `webs/lliuraments.js` exports the pure functions this task needs, with no DOM, no `fetch`, and no Node APIs:
   - `validateDelivery(body)` — returns `{ ok: true, date }` when `body.date` is a non-blank string in `YYYY-MM-DD` format, and `{ ok: false, error }` otherwise.
   - `upsertDelivery(data, studentId, practiceId, date)` — returns the new data with the delivery for the pair set to `date`, replacing any existing one; it does not mutate the input.

3. **Page:** clicking any cell opens a dialog with a native date picker (`<input type="date">`) and a label. The dialog title is `Marcar lliurament` when the cell is pending and `Corregir lliurament` when the cell already has a date. The dialog has a `Desa` button and a `Cancel·la` button. After saving, the cell repaints at once with the new status and letter (`Lliurat`, `Tard`, or `Pendent`) without reloading the page. If the server does not respond or returns an error, the page shows the message `No s'ha pogut desar el lliurament.` and rolls the cell back.

4. **Tests:** `npm test` passes. `tests/lliuraments.test.mjs` covers `validateDelivery` (a valid date, a missing date, a blank date, and a wrong format) and `upsertDelivery` (setting a new delivery and replacing an existing one, without mutating the input). `tests/api.test.mjs` starts `createServer` on port 0 with a temporary copy of the data and covers `PUT /api/deliveries/:studentId/:practiceId`: the happy path responding `200` with the full updated data, `400` on a malformed body, and `404` on a `studentId` or `practiceId` that does not exist. No test modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `validateDelivery` and `upsertDelivery`, importing `webs/lliuraments.js` directly with `node:test` and `node:assert`.
- `tests/api.test.mjs` — API tests for `PUT /api/deliveries/:studentId/:practiceId`, starting `createServer` on port 0 with a temporary copy of the data, making requests with `fetch`, and closing the server when done.