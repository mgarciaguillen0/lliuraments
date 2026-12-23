# Lliuraments — OpenCode harness

This file documents how the OpenCode harness for this project works: when the
task flow runs, how tasks are tracked, which agents and skills are involved, the
project layout, the validation rules, and the language rules.

## When the task flow runs

The task flow runs **only** when you invoke `/next-task` or explicitly ask to
continue developing tasks.

For normal prompts — greetings, questions, debugging, or any other request that
is not about advancing the task list — respond normally and do **not** touch the
`## Tasks` section of `PLAN.md`.

## Tasks

- Each task is a Markdown file in `tasks/`, one file per task.
- The `## Tasks` section of `PLAN.md` is the single source of truth for the
  order and the state of every task.
- A task carries one of these states:
  - `N:[backlog]`
  - `N:[ready]`
  - `N:[in progress]`
  - `N:[in review]`
  - `N:[done]`
- `N` is the task number; lower numbers have higher priority.

## The /next-task command

`/next-task` runs exactly one task:

1. It picks the highest-priority `[ready]` task (the lowest `N`).
2. It implements only that task.
3. It verifies the task's acceptance criteria.
4. It marks the task as `[done]` only if every acceptance criterion passes.
5. It makes one commit for the task.

It never works on more than one task in a single run.

## Agents

The harness uses three agents, defined in `.agents/agents/`:

- **orchestrator** — coordinates the work one task at a time. It picks the
  first `[ready]` task, delegates it, and marks it done only when every
  acceptance criterion passes. It never writes code; the only file it edits is
  `PLAN.md`, and only its `## Tasks` section. It makes the commit itself.
- **programmer** — implements exactly one task with small, dependency-free
  changes and reports the files it changed. It never edits `PLAN.md` or
  `tasks/`.
- **reviewer** — reviews the files changed by the task, checks every acceptance
  criterion, and runs the tests. It never edits any file.

## Skills

Two skills are available, defined in `.agents/skills/`:

- **project-design** — design rules for the pages, so they look like a finished
  product and not a prototype. Used whenever HTML or CSS is written or changed.
- **code-review** — the review checklist used to validate a task's changes.

## Project structure

- `server.js` — the server, at the repository root. Uses only Node built-in
  modules. Exports `createServer(dataFile)`.
- `webs/` — the web files: `index.html`, `styles.css`, `main.js` (DOM code), and
  `lliuraments.js` (pure logic).
- `data/lliuraments.json` — the single data file (gitignored).
- `tests/` — the tests, using `node:test` and `node:assert`.

The application starts with `npm start` and opens at `http://localhost:3000`.

## Validation

- Run `npm test` to validate. A task is done only if the tests pass.
- `npm test` runs `node --test`, which discovers the test files in `tests/`.
- Never run `npm start` during validation: it never ends.

## Language

Everything in the harness — the agents, the commands, the skills, and this
`AGENTS.md` — is written in English, as is the code, the comments, the names of
files and functions, the JSON keys, `PLAN.md`, the tasks, and the commit
messages. This holds even when the user writes in Catalan.

Only two things are in Catalan: the text the user sees on the web, and
`README.md`.

Responses to the user are written in the user's language.

## MCPs

- Google Drive and Google Sheets MCPs: configured globally; act on my Google
  account with OAuth (drive scope). Creating files is allowed; every other Drive
  tool asks me first; sharing is denied.
- Gmail MCP: configured globally (gmail.modify scope). Every Gmail tool asks me
  first, including sending; creating filters is denied.