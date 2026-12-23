# T03 · Undo a delivery

Depends on: T02

## Goal

Let the teacher click a filled cell and choose *Unmark*, which opens a confirmation dialog naming the student and the practice; only after confirming does the cell return to pending, and cancelling leaves it untouched.

## Context

This is the third feature of the build order in `PLAN.md` (section 5, feature 3). It builds on the mark-and-correct flow of T02 and adds the undo operation. Because a delivery is identified by the pair `(studentId, practiceId)`, undoing is an exact `delete` of that pair, not an update.

## Do not

- Do not add forms or endpoints to manage students or practices; that belongs to later tasks.
- Do not change the mark-and-correct behaviour of T02.
- Do not add any dependency; use only Node built-in modules and the browser.
- Do not create web files at the repository root; all web files live in `webs/`.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server:** `DELETE /api/deliveries/:studentId/:practiceId` removes the delivery for the pair and responds `200` with the full updated data. A `studentId` or `practiceId` that does not resolve, or a delivery that does not exist, responds `404` with the body `{ "error": "not found" }`. Nothing changes on disk when the response is `404`.

2. **Logic:** `webs/lliuraments.js` exports the pure function this task needs, with no DOM, no `fetch`, and no Node APIs:
   - `removeDelivery(data, studentId, practiceId)` — returns the new data with the delivery for the pair removed; it does not mutate the input.

3. **Page:** clicking a filled cell offers the action `Desmarcar`, which opens a confirmation dialog naming the student and the practice, for example `Desmarcar el lliurament d'Ada Lovelace a la Pràctica 1?`. The dialog has a `Desmarcar` button and a `Cancel·la` button. Only after confirming does the cell return to `Pendent` and repaint without reloading the page; cancelling leaves the cell untouched. If the server does not respond or returns an error, the page shows the message `No s'ha pogut desmarcar el lliurament.` and keeps the cell as it was.

4. **Tests:** `npm test` passes. `tests/lliuraments.test.mjs` covers `removeDelivery` (removing an existing delivery and leaving the data unchanged when the pair does not exist, without mutating the input). `tests/api.test.mjs` starts `createServer` on port 0 with a temporary copy of the data and covers `DELETE /api/deliveries/:studentId/:practiceId`: the happy path responding `200` with the full updated data, and `404` on a `studentId` or `practiceId` that does not exist and on a `DELETE` to an already-deleted delivery. No test modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `removeDelivery`, importing `webs/lliuraments.js` directly with `node:test` and `node:assert`.
- `tests/api.test.mjs` — API tests for `DELETE /api/deliveries/:studentId/:practiceId`, starting `createServer` on port 0 with a temporary copy of the data, making requests with `fetch`, and closing the server when done.