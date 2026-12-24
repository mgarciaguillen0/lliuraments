import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// The data file lives at the repository root, three levels above this
// directory. The path is resolved from this file (import.meta.url), not from
// the current working directory, because OpenCode starts the MCP server from
// another folder.
const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.resolve(SERVER_DIR, "..", "..", "..", "data", "lliuraments.json");

// --- Pure logic (exported so the tests can use sample data) ---

// Returns true when value is a real calendar date in YYYY-MM-DD format.
export function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Returns, for each student (or only the students of the given group when
// group is not empty), the practices they have not delivered yet.
export function getPendingPractices(data, group = "") {
  const delivered = new Set(
    data.deliveries.map((delivery) => `${delivery.studentId}:${delivery.practiceId}`)
  );
  const students = group
    ? data.students.filter((student) => student.group === group)
    : data.students;
  return students.map((student) => ({
    studentId: student.id,
    name: student.name,
    group: student.group,
    pending: data.practices
      .filter((practice) => !delivered.has(`${student.id}:${practice.id}`))
      .map((practice) => ({
        practiceId: practice.id,
        title: practice.title,
        dueDate: practice.dueDate
      }))
  }));
}

// Validates a new delivery against the data. Returns an error message when
// the delivery is invalid, or null when it can be added.
export function validateAddDelivery(data, { studentId, practiceId, date }) {
  if (!data.students.some((student) => student.id === studentId)) {
    return `Student ${studentId} does not exist.`;
  }
  if (!data.practices.some((practice) => practice.id === practiceId)) {
    return `Practice ${practiceId} does not exist.`;
  }
  if (!isValidDate(date)) {
    return `Invalid date "${date}": it must be a real date in YYYY-MM-DD format.`;
  }
  if (
    data.deliveries.some(
      (delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId
    )
  ) {
    return `Student ${studentId} has already delivered practice ${practiceId}.`;
  }
  return null;
}

// Validates the removal of a delivery. Returns an error message when the
// delivery does not exist, or null when it can be removed.
export function validateRemoveDelivery(data, { studentId, practiceId }) {
  if (
    !data.deliveries.some(
      (delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId
    )
  ) {
    return `Delivery not found: student ${studentId} has not delivered practice ${practiceId}.`;
  }
  return null;
}

// --- File access ---

async function readData() {
  const raw = await readFile(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

async function writeData(data) {
  await writeFile(DATA_FILE, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

// --- MCP server ---

const server = new McpServer({
  name: "deliveries",
  version: "1.0.0"
});

server.registerTool(
  "list_pending",
  {
    description:
      "List, for each student (or only the students of the given group), " +
      "the practices they have not delivered yet.",
    inputSchema: {
      group: z.string().optional().describe("Filter students by group, e.g. DAM-1")
    }
  },
  async ({ group }) => {
    const data = await readData();
    const pending = getPendingPractices(data, group ?? "");
    return {
      content: [{ type: "text", text: JSON.stringify(pending, null, 2) }]
    };
  }
);

server.registerTool(
  "add_delivery",
  {
    description:
      "Add a delivery of a practice by a student and save the data file. " +
      "Fails without saving anything when the student or the practice does " +
      "not exist, when the date is not a real YYYY-MM-DD date, or when the " +
      "student has already delivered that practice.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student"),
      practiceId: z.number().int().describe("Id of the practice"),
      date: z.string().describe("Delivery date in YYYY-MM-DD format")
    }
  },
  async ({ studentId, practiceId, date }) => {
    const data = await readData();
    const error = validateAddDelivery(data, { studentId, practiceId, date });
    if (error) {
      return {
        content: [{ type: "text", text: error }],
        isError: true
      };
    }
    data.deliveries.push({ studentId, practiceId, date });
    await writeData(data);
    return {
      content: [
        {
          type: "text",
          text: `Delivery added: student ${studentId} delivered practice ${practiceId} on ${date}.`
        }
      ]
    };
  }
);

server.registerTool(
  "remove_delivery",
  {
    description:
      "Remove a delivery of a practice by a student and save the data file. " +
      "Fails without saving anything when that delivery does not exist.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student"),
      practiceId: z.number().int().describe("Id of the practice")
    }
  },
  async ({ studentId, practiceId }) => {
    const data = await readData();
    const error = validateRemoveDelivery(data, { studentId, practiceId });
    if (error) {
      return {
        content: [{ type: "text", text: error }],
        isError: true
      };
    }
    data.deliveries = data.deliveries.filter(
      (delivery) => !(delivery.studentId === studentId && delivery.practiceId === practiceId)
    );
    await writeData(data);
    return {
      content: [
        {
          type: "text",
          text: `Delivery removed: student ${studentId} no longer has practice ${practiceId} delivered.`
        }
      ]
    };
  }
);

// Only start the server when this file is run directly, not when it is
// imported by the tests, so the tests can exit cleanly.
const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}