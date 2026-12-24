# Lliuraments — Implementation plan

## 1. Objective

A single-user web app a teacher keeps open on their own computer while teaching. It shows one grid: a row per student, a column per practice. Every cell answers one question at a glance — *has this student submitted this practice, did they submit it late, or is it still pending?*

Three things drive the design:

- **Read first.** The grid must be scannable from the front row of a classroom, so status is carried by colour *and* a letter (A / T / P) *and* text, never by colour alone.
- **Trustworthy edits.** A cell is a record, not a free-text field: the teacher picks a date, the cell locks, and unlocking it is a deliberate two-step action.
- **No accounts, no cloud.** One person, one machine, one JSON file. No login, no sessions, no third-party packages, no bundler.

## 2. Folder structure

```
lliuraments/
├── server.js                 Node http + fs only: static files + /api; exports createServer(dataFile)
├── package.json              scripts only, zero dependencies, "type": "module"
├── README.md                 how to run, how to test, API reference
├── .gitignore              ✓ exists — add data/lliuraments.json
├── tests/                  Node test-runner files (node:test + node:assert)
│   ├── lliuraments.test.mjs   pure logic in webs/lliuraments.js
│   └── api.test.mjs           createServer on port 0 with a temporary copy of the data
├── data/
│   └── lliuraments.json    the single data file (gitignored)
└── webs/
    ├── index.html
    ├── styles.css
    ├── main.js             DOM code: listeners, fetch calls, rendering
    └── lliuraments.js      pure logic — no DOM, no fetch, no Node APIs
```

**Why `webs/lliuraments.js` and not `src/` + `tests/`:** the browser cannot import a file that lives outside the served root, and I refuse to duplicate logic into a second `tests/src` copy (that copy would drift from the real code and the tests would prove nothing). So the logic module lives in `webs/lliuraments.js`, is imported by `webs/main.js` over HTTP, and is imported directly by `tests/lliuraments.test.mjs` from disk. One copy, two consumers.

**Module system:** `package.json` sets `"type": "module"`, so `server.js`, `tests/*.test.mjs` and `webs/lliuraments.js` are all ES modules. The browser loads them with `<script type="module">`, which means every import specifier must carry an explicit `./` prefix and `.js` extension (`./lliuraments.js`) — that is the one rule that keeps the same file working in both runtimes.

**Scripts:**

```json
{ "start": "node server.js", "test": "node --test" }
```

`npm start` also prints `http://localhost:3000` and calls `child_process.spawn("cmd", ["/c", "start", "", "http://localhost:3000"])` to open the browser (guarded by `process.platform === "win32"`).

**Server responsibilities:** parse the URL, route `/api/*` to JSON handlers and everything else to static files from `webs/`, set `Content-Type` correctly (`text/javascript` for `.js` is what makes modules work), reject `..` in paths, reject bodies larger than 100 kB, and answer `404` for unknown paths. `server.js` exports `createServer(dataFile)`, which returns the server without listening; it listens only when run directly, on the `PORT` environment variable or port 3000, with `data/lliuraments.json`.

**Store responsibilities** (`server.js`): `readData()` reads and `JSON.parse`s the data file on every request, creating `{practices:[],students:[],deliveries:[]}` if the file is missing; `writeData()` writes the whole file back on every change, first to a temporary file and then renaming it, so no copy is kept in memory. Writes are serialised through a one-slot `writeQueue` promise chain, so two requests landing in the same tick cannot interleave a read-modify-write and lose one of them.

## 3. Data model

Single file `data/lliuraments.json`, three sibling arrays:

```json
{
  "practices": [
    { "id": 1, "title": "Pràctica 1", "dueDate": "2026-09-24" },
    { "id": 2, "title": "Pràctica 2", "dueDate": "2026-10-08" }
  ],
  "students": [
    { "id": 1, "name": "Ada Lovelace", "group": "DAM-1" },
    { "id": 2, "name": "Alan Turing",  "group": "DAM-1" }
  ],
  "deliveries": [
    { "studentId": 1, "practiceId": 1, "date": "2026-09-23" },
    { "studentId": 2, "practiceId": 1, "date": "2026-09-29" }
  ]
}
```

**Decisions and why:**

- **`deliveries` has no `id`.** Its identity is the pair `(studentId, practiceId)`, so at most one delivery can exist per student/practice. That makes "undo a delivery" an exact `delete` instead of an update, and removes any need for a fourth id counter.
- **`students.group` is a free-text label**, not a foreign key to a groups table. It scopes a student's row and lets one file serve several classes.
- **`dueDate` is required** on a practice. Without it, "late" and "days remaining" have no definition.
- **Ids are per-list counters** (`max(id) + 1`), so student 1 and practice 1 can coexist. `deliveries` are keyed by the pair, so no ambiguity.
- **Server-side validation** rejects: missing/blank `title` or `name`, a `dueDate` that is not `YYYY-MM-DD`, a `date` that is not `YYYY-MM-DD`, a `group` longer than 40 characters, and any `studentId`/`practiceId` that does not resolve.
- **Cascade deletes:** removing a student or a practice removes their deliveries, so the grid can never render a ghost cell.
- **Dates are compared as UTC midnights** (`Date.UTC` on the parsed Y/M/D), never `new Date(str)`. That kills the whole class of off-by-one timezone bugs.
- **Status rule:** `date > dueDate` → `late`; `date <= dueDate` → `on-time`; no delivery → `pending`. A delivery whose `date` is *before* the due date is still `on-time` (early submission is normal), and a delivery whose `date` is *after* the due date is `late` even if the teacher marks it today — the grid shows reality, not bookkeeping.

**API** (all JSON; every correct write responds with `200` and the full updated data; `400` → `{ "error": "…" }`, `404` → `{ "error": "not found" }`):

| Method | Path | Behaviour |
|---|---|---|
| GET | `/api/data` | `{ practices, students, deliveries }` — the whole snapshot, one round trip; the page fetches it with `cache: "no-store"` |
| POST | `/api/students` | `{name, group}` → `200` with the full updated data |
| PUT | `/api/students/:id` | `{name, group}` → `200` with the full updated data |
| DELETE | `/api/students/:id` | → `200` with the full updated data |
| POST | `/api/practices` | `{title, dueDate}` → `200` with the full updated data |
| PUT | `/api/practices/:id` | `{title, dueDate}` → `200` with the full updated data |
| DELETE | `/api/practices/:id` | → `200` with the full updated data |
| PUT | `/api/deliveries/:studentId/:practiceId` | `{date}` → `200` with the full updated data — mark **and** correct a date |
| DELETE | `/api/deliveries/:studentId/:practiceId` | → `200` with the full updated data — the undo |

Unknown path → `404`; malformed JSON body → `400`; id that does not exist → `404`; bodies larger than 100 kB are rejected. Error bodies are always `{ "error": "message" }` and nothing changes on disk.

**The client keeps a local copy of the snapshot** and recomputes the grid from it, so marking a cell repaints instantly and rolls back (with a visible error) if the request fails.

**Grid rendering:** a real `<table>` with `<caption>`, `<thead>` and `<th scope="col">` per practice, `<th scope="row">` per student, and a `<tfoot>`/trailing columns for the per-student totals. Cells are `<button>`s (keyboard reachable, announced as "Ada Lovelace, Pràctica 2, pending, activate to mark"). Below 720px the table wrapper scrolls horizontally with the name column pinned, and a compact card list replaces the table — because a 25-column table is not usable on a phone, and hiding it entirely is worse than replacing it.

## 4. Testing strategy

**Automatic — `npm test`, nothing installed, no browser, no running server.**

- **Unit** (`tests/lliuraments.test.mjs`) — import `webs/lliuraments.js` directly:
  - `statusOf`: on-time, late, pending; the exact due-date boundary; a date one day past the due date; an invalid `date` string.
  - `daysLeft`: negative, zero ("due today"), positive, and identical results at UTC+12 and UTC−5 (the timezone regression guard).
  - `countFor` / `rateFor`: totals for a student, percentage and `pending` count for a practice, empty and full groups.
  - `nextId` on an empty list and on a list with gaps; cascade delete removes the right deliveries; every validator's accept/reject pair.
  - the view-model builder — a student with a late delivery is counted *once* in `late` and *not* in `onTime`; a practice with no deliveries yields `rate: 0`, not `NaN`.
- **API** (`tests/api.test.mjs`) — `createServer` on port `0` with a temporary copy of the data, real `fetch` against it, temp data file per run: happy path for each route, plus `400` on a malformed body, `404` on an unknown path and on a missing id, `404` on a `PUT` to an already-deleted delivery, cascade delete, bodies larger than 100 kB rejected, and one test that asserts `GET /` and `/styles.css` come back `200` with the right `Content-Type` (that is what catches a broken `<script type="module">` before you ever open a browser). No test may modify `data/lliuraments.json`.

**Manual checklist** (run once, at the end, by hand):

1. `npm start` from a cold clone — server boots, browser opens, `data/lliuraments.json` is created.
2. Zoom the grid to 25 practices and 30 students; confirm the name column stays pinned and the header row stays put.
3. Phone at 375px and laptop at 1440px — no clipped text, no accidental horizontal page scroll.
4. Keyboard only: Tab through the whole grid, activate a cell, confirm the undo dialog, press `Esc` to dismiss it.
5. Screen reader (NVDA is already on Windows): table caption, row/column headers announced, status text read, not just colour.
6. Contrast of the three status colours against white and against the dark background, in both themes.
7. Kill the server mid-edit, restart, confirm the data on disk matches what the screen showed.
8. Edit the same cell from two browser tabs and confirm the stale tab does not silently overwrite the fresh one.

## 5. The six features, in build order

1. **Server and grid, read-only** — The teacher starts the app with `npm start`, sees the full student × practice grid with correct statuses, totals and due-date countdowns computed from a hand-written `data/lliuraments.json`, and can change nothing yet.
2. **Mark and correct a delivery** — The teacher clicks any pending or filled cell, picks the submission date in a native date picker, sees the cell change colour and letter at once, and can correct the date later from the same dialog.
3. **Undo a delivery** — The teacher clicks a filled cell and chooses *Unmark*, which opens a confirmation dialog naming the student and the practice; only after confirming does the cell return to pending, and cancelling leaves it untouched.
4. **Manage students** — The teacher adds a student (name + group), edits an existing one, and deletes one, and the grid gains, renames or loses that row immediately, with that student's deliveries removed from the totals.
5. **Manage practices** — The teacher adds a practice (title + due date), edits an existing one, and deletes one, and the grid gains, renames or loses that column, with the per-student totals and per-practice percentages recomputed.
6. **Polish it into a product** — The teacher can filter the grid by group, switch between a light and a dark theme, and work comfortably on a phone or with only the keyboard, with no layout breakage, no colour-only status and no unlabelled control.

## Tasks

1:[done] T01 · Server and read-only grid — tasks/T01-server-and-grid.md
2:[done] T02 · Mark and correct a delivery — tasks/T02-mark-and-correct-a-delivery.md (depends on T01)
3:[done] T03 · Undo a delivery — tasks/T03-undo-a-delivery.md (depends on T02)
4:[done] T04 · Manage students — tasks/T04-manage-students.md (depends on T03)
5:[done] T05 · Manage practices — tasks/T05-manage-practices.md (depends on T04)
6:[done] T06 · Polish it into a product — tasks/T06-polish-product.md (depends on T05)
7:[done] T07 · Filter the student table by name — tasks/T07-filter-students-by-name.md (depends on T06)
