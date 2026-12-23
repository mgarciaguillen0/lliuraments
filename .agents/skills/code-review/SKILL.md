---
name: code-review
description: Reviews changes in this application, built with HTML, CSS, JavaScript and a Node server with no dependencies. Use it whenever a task has been implemented and its changes need to be reviewed and validated.
---

# Code review

Review the changes of the current task in this order:

1. **Acceptance criteria**: check every acceptance criterion of the current task.
2. **No regressions**: check that the existing functionality still works.
3. **Data only through the API**: the page fetches and saves data only through the server API, and it does not carry any data written into the code.
4. **Server safety**: the server validates everything it receives, responds with the correct HTTP code, and never serves files from outside `webs/`.
5. **Safe insertion**: text that comes from data is inserted into the page with `textContent`, never with `innerHTML`.
6. **Design rules**: the page complies with the rules of the `project-design` skill.
7. **Code quality**: the code is simple and readable, with no dead code and no `console.log`.

Prefer small, concrete corrections. Avoid large refactorings.

## Validation

- Run `npm test` and include its output in the report. A task is done only if the tests pass.
- Never run `npm start`: it never ends.

## Structure

- `server.js` at the repository root uses only Node built-in modules (`node:http`, `node:fs`, `node:path`, ...).
- All web files live in `webs/`: `webs/index.html`, `webs/styles.css`, `webs/main.js` (DOM code), and `webs/lliuraments.js` (pure logic). No web file at the repository root.
- Data lives in `data/lliuraments.json`.

## Data flow

- The page gets the data with `fetch` and `cache: "no-store"` from `GET /api/data`, and saves every change by calling the API. It never reads the JSON file directly and never carries data written into the code or the HTML.
- After every change the page redraws itself with the data the server responds with, without reloading. If the server does not respond or returns an error, the page shows a visible message instead of staying blank.
- Every task that adds a feature makes it visible on the page, not only in tests.

## Server

- `server.js` exports `createServer(dataFile)`, which returns the server without listening; it listens only when run directly, on the `PORT` environment variable or port 3000, with `data/lliuraments.json`.
- It reads the data file on every request and saves it on every change (first to a temporary file, then renamed), keeping no copy in memory.
- Every correct write responds with 200 and the full updated data. Invalid data or malformed JSON gets 400, and an unknown route or id gets 404, always with the body `{ "error": "message" }` and without changing anything.
- It never accepts bodies larger than 100 kB and never serves files from outside `webs/`.

## Page rules

- The text the user sees on the page is in Catalan. The states of a delivery are always shown as: Lliurat, Tard, Pendent.
- Dates are shown on the page as DD/MM/YYYY (for example 05/03/2026), even when the JSON stores them as YYYY-MM-DD.
- Text that comes from data is inserted with `textContent`, never with `innerHTML`.

## Tests

- The app logic lives as pure functions in `webs/lliuraments.js`, an ES module used by both the page and the server, separated from the DOM code and from the server.
- Logic tests are in `tests/lliuraments.test.mjs` with `node:test` and `node:assert`.
- API tests are in `tests/api.test.mjs`: they start `createServer` on port 0 with a temporary copy of the data, make requests with `fetch`, and close the server when done.
- No test may modify `data/lliuraments.json`.