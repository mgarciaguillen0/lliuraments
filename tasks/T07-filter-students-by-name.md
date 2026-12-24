# T07 · Filter the student table by name

Depends on: T06

## Goal

Let the teacher filter the student table by name: typing text into a filter field shows only the students whose name contains that text, case-insensitively, in real time, without changing the data or the original order.

## Context

This task comes from GitHub issue #1 ("Filtrar la taula d'alumnes pel nom") in `mgarciaguillen0/lliuraments`. It builds on the complete grid and the group filter of T01–T06. The single responsibility of this task is the pure name-filter logic and its unit tests; the page wiring that calls it is a thin consumer of that function.

## Do not

- Do not add API routes or change the behaviour of existing API routes; this task is page- and logic-only.
- Do not add the group filter, theme switching, or mobile/keyboard polish; those belong to T06.
- Do not change the data model or the meaning of the statuses `Lliurat`, `Tard`, and `Pendent`.
- Do not add any dependency; use only Node built-in modules and the browser.
- Do not create web files at the repository root; all web files live in `webs/`.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server:** this task adds no new API route and changes no existing route. `GET /api/data` still responds `200` with `{ "practices": [...], "students": [...], "deliveries": [...] }`, and an unknown path still responds `404` with the body `{ "error": "not found" }`. There is no request body to validate and no id in any path for this task.

2. **Logic:** `webs/lliuraments.js` exports the pure function this task needs, with no DOM, no `fetch`, and no Node APIs:
   - `filterStudentsByName(data, query)` — returns a new snapshot with only the students whose `name` contains `query` as a case-insensitive substring, and only the deliveries whose `studentId` belongs to those students; when `query` is `""` it returns all students and all deliveries; it preserves the original order of the students and does not mutate the input.

3. **Page:** the page shows a name filter field near the student table. As the teacher types, the table shows only the students whose name contains the text, without distinguishing case, and updates in real time without pressing a button. If no student matches, the page shows `No hi ha alumnes que coincideixin.`. Clearing the field shows the full list again. The filter changes only the view, never the data or the original order.

4. **Tests:** `npm test` passes. `tests/lliuraments.test.mjs` covers `filterStudentsByName` (a case-insensitive substring match, an empty `query` returning all students and deliveries, no match returning an empty result, preserving the original order, and not mutating the input). `tests/api.test.mjs` adds no new API test because this task adds no API route; the existing API tests continue to pass. No test modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `filterStudentsByName`, importing `webs/lliuraments.js` directly with `node:test` and `node:assert`.
- `tests/api.test.mjs` — existing API tests only; this task adds no API route and therefore adds no new API test.