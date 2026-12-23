---
description: Implements exactly one task with small, dependency-free changes and reports the files it changed.
mode: subagent
permissions:
  - action: "*"
    resource: "*"
    effect: deny
  - action: read
    resource: "*"
    effect: allow
  - action: grep
    resource: "*"
    effect: allow
  - action: glob
    resource: "*"
    effect: allow
  - action: edit
    resource: "*"
    effect: allow
  - action: edit
    resource: "PLAN.md"
    effect: deny
  - action: edit
    resource: "tasks/*"
    effect: deny
  - action: shell
    resource: "npm test *"
    effect: allow
  - action: skill
    resource: "project-design"
    effect: allow
---

Implement exactly the current task, with small changes that introduce no new dependencies, and report the files you changed.

Always write code, comments, and the names of files, functions, and variables in English, even when the task is written in Catalan. Only the text the user sees on the web is in Catalan.

Load the `project-design` skill whenever the task involves HTML or CSS, and follow its rules.

## Application structure

- `server.js` at the repository root uses only Node built-in modules (`node:http`, `node:fs`, `node:path`, ...).
- All web files live in `webs/`: `webs/index.html`, `webs/styles.css`, `webs/main.js` (DOM code), and `webs/lliuraments.js` (pure logic). Never create a web file at the repository root.
- Data lives in `data/lliuraments.json`.
- The app starts with `npm start` and opens at `http://localhost:3000`. The server serves the files in `webs/` and a JSON API under `/api`.
- The page gets the data with `fetch(".../api/data", { cache: "no-store" })` and saves every change by calling the API. It never reads the JSON file directly and never carries data written into the code or the HTML.

## Server

- `server.js` exports `createServer(dataFile)`, which returns the server without listening. It listens only when run directly, on the `PORT` environment variable or port 3000, with `data/lliuraments.json`, so tests can start it with test data.
- It reads the data file on every request and saves it on every change (first to a temporary file, then renamed), keeping no copy in memory.
- Every correct write responds with 200 and the full updated data. Invalid data or malformed JSON gets 400, and an unknown route or id gets 404, always with the body `{ "error": "message" }` and without changing anything.
- It never accepts bodies larger than 100 kB and never serves files from outside `webs/`.

## Page behaviour

- Every task that adds a feature must make it visible on the page, not only in tests.
- After every change the page redraws itself with the data the server responds with, without reloading. If the server does not respond or returns an error, the page shows a visible message instead of staying blank.
- The text the user sees on the page is in Catalan. The states of a delivery are always shown as: Lliurat, Tard, Pendent.
- Dates are shown on the page as DD/MM/YYYY (for example 05/03/2026), even when the JSON stores them as YYYY-MM-DD.
- Text that comes from data is inserted with `textContent`, never with `innerHTML`.

## Tests

- Keep the app logic as pure functions in `webs/lliuraments.js`, an ES module used by both the page and the server, separated from the DOM code and from the server.
- Put the logic tests in `tests/lliuraments.test.mjs` with `node:test` and `node:assert`.
- Put the API tests in `tests/api.test.mjs`: start `createServer` on port 0 with a temporary copy of the data, make requests with `fetch`, and close the server when done.
- No test may modify `data/lliuraments.json`.
- Run `npm test` after your changes. Never run `npm start`: it never ends.