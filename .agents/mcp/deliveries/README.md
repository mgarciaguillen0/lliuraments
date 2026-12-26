# deliveries MCP

A simple Model Context Protocol (MCP) server, written in Node.js with ES
modules, that lets an agent consult, add and remove student deliveries in
`data/lliuraments.json` without editing the file by hand.

The only dependencies are the official MCP SDK (`@modelcontextprotocol/sdk`)
and `zod`.

## Tools

- **list_pending** — optional parameter `group` (string). Returns, for each
  student (or only the students of the given group), the practices they have
  not delivered yet.
- **add_delivery** — parameters `studentId` (integer), `practiceId` (integer)
  and `date` (string in `YYYY-MM-DD` format). Adds the delivery to
  `deliveries` and saves the file. It fails, without saving anything, when
  the student does not exist, the practice does not exist, the date is not a
  real `YYYY-MM-DD` date, or the student has already delivered that practice.
- **remove_delivery** — parameters `studentId` (integer) and `practiceId`
  (integer). Removes that delivery from `deliveries` and saves the file. It
  fails, without saving anything, when that delivery does not exist.

Every error message says what failed. The data file is saved as JSON with
2-space indentation.

## Data file

The server reads and writes `data/lliuraments.json` at the repository root.
The path is resolved from the location of `server.js` (via `import.meta.url`),
not from the current working directory, so it works no matter which folder
starts the server. The structure of the file is not changed:

- `practices`: `{ id, title, dueDate }`
- `students`: `{ id, name, group, observations }`
- `deliveries`: `{ studentId, practiceId, date }`

## Run

The server speaks MCP over stdio. It is registered in the project's
`opencode.json` as a local MCP server:

```json
"mcp": {
  "deliveries": {
    "type": "local",
    "command": ["node", ".agents/mcp/deliveries/server.js"]
  }
}
```

## Tests

The pure logic (pending list and validation) lives in exported functions that
receive the data as a parameter. `server.test.js` tests them with sample data
using `node:test` and `node:assert`; the tests never read or modify
`data/lliuraments.json`.

```sh
npm install
npm test
```