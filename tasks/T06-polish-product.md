# T06 · Polish it into a product

Depends on: T05

## Goal

Let the teacher filter the grid by group, switch between a light and a dark theme, and work comfortably on a phone or with only the keyboard, with no layout breakage, no colour-only status, and no unlabelled control.

## Context

This is the sixth feature of the build order in `PLAN.md` (section 5, feature 6). It builds on the complete grid and management flows of T01–T05. The page already shows status as text and colour; this task makes the existing grid usable on a phone, with only the keyboard, and with a group filter and a theme switch.

## Do not

- Do not add API routes or change the behaviour of existing API routes; this task is page-only.
- Do not add forms or endpoints to manage students, practices, or deliveries; those belong to T02–T05.
- Do not change the data model or the meaning of the statuses `Lliurat`, `Tard`, and `Pendent`.
- Do not add any dependency; use only Node built-in modules and the browser.
- Do not create web files at the repository root; all web files live in `webs/`.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server:** this task adds no new API route and changes no existing route. `GET /api/data` still responds `200` with `{ "practices": [...], "students": [...], "deliveries": [...] }`, and an unknown path still responds `404` with the body `{ "error": "not found" }`. There is no request body to validate and no id in any path for this task.

2. **Logic:** `webs/lliuraments.js` exports the pure functions this task needs, with no DOM, no `fetch`, and no Node APIs:
   - `groupOptions(data)` — returns the unique, sorted, non-empty `group` values from `data.students` as an array of strings.
   - `filterByGroup(data, group)` — returns a new snapshot with only the students whose `group` matches `group`, and only the deliveries whose `studentId` belongs to those students; when `group` is `""` it returns all students and all deliveries; it does not mutate the input.

3. **Page:** the page shows a `Grup` filter with the option `Tots els grups` and one option per group returned by `groupOptions(data)`. It shows a theme button labelled `Tema fosc` when the current theme is light and `Tema clar` when the current theme is dark. Below 720px the table wrapper scrolls horizontally with the name column pinned, and a compact card list replaces the table. Every interactive control has a visible label or an `aria-label`, every cell remains reachable with Tab and activatable with Enter or Space, and status is shown as text and colour, never by colour alone. If the group filter produces no rows, the page shows `No hi ha estudis per a aquest grup.`.

4. **Tests:** `npm test` passes. `tests/lliuraments.test.mjs` covers `groupOptions` (unique, sorted, non-empty groups) and `filterByGroup` (filtering students and their deliveries, returning all data for `""`, and not mutating the input). `tests/api.test.mjs` adds no new API test because this task adds no API route; the existing API tests continue to pass. No test modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `groupOptions` and `filterByGroup`, importing `webs/lliuraments.js` directly with `node:test` and `node:assert`.
- `tests/api.test.mjs` — existing API tests only; this task adds no API route and therefore adds no new API test.