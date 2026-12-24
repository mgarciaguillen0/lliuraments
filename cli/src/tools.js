import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Path to the data file, computed from this module's location (not the cwd).
const DATA_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "lliuraments.json");

// Reads and parses the data file on every call. Never writes to it.
function loadData() {
  return JSON.parse(readFileSync(DATA_PATH, "utf8"));
}

// Lowercases and removes accents so that "julia" matches "Júlia".
function normalizeText(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Returns the student with the given integer id, or null.
function findStudentById(students, studentId) {
  return students.find((student) => student.id === studentId) ?? null;
}

// Validates that studentId is an integer id of an existing student.
// Returns the student, or an error object.
function resolveStudent(data, studentId) {
  if (!Number.isInteger(studentId)) {
    return { error: "studentId must be an integer" };
  }
  const student = findStudentById(data.students, studentId);
  if (!student) {
    return { error: "student not found" };
  }
  return student;
}

// Finds a student by first name, ignoring case and accents.
function get_student_by_name({ name }) {
  try {
    if (typeof name !== "string" || name.trim() === "") {
      return { error: "name must be a non-empty string" };
    }
    const data = loadData();
    const query = normalizeText(name.trim());
    const student = data.students.find(
      (candidate) => normalizeText(candidate.name.split(/\s+/)[0]) === query
    );
    if (!student) {
      return { error: "student not found" };
    }
    return student;
  } catch {
    return { error: "failed to read data file" };
  }
}

// Counts delivered (on time), late and pending practices for a student.
function get_student_summary({ studentId }) {
  try {
    const data = loadData();
    const student = resolveStudent(data, studentId);
    if (student.error) {
      return student;
    }

    const deliveriesByPractice = new Map(
      data.deliveries
        .filter((delivery) => delivery.studentId === studentId)
        .map((delivery) => [delivery.practiceId, delivery.date])
    );

    let delivered = 0;
    let late = 0;
    for (const practice of data.practices) {
      const date = deliveriesByPractice.get(practice.id);
      if (date === undefined) continue;
      if (date > practice.dueDate) {
        late += 1;
      } else {
        delivered += 1;
      }
    }

    return {
      studentId,
      delivered,
      late,
      pending: data.practices.length - delivered - late,
    };
  } catch {
    return { error: "failed to read data file" };
  }
}

// Lists the practices a student has not delivered yet.
function get_pending_practices({ studentId }) {
  try {
    const data = loadData();
    const student = resolveStudent(data, studentId);
    if (student.error) {
      return student;
    }

    const deliveredPracticeIds = new Set(
      data.deliveries
        .filter((delivery) => delivery.studentId === studentId)
        .map((delivery) => delivery.practiceId)
    );

    const practices = data.practices
      .filter((practice) => !deliveredPracticeIds.has(practice.id))
      .map(({ id, title, dueDate }) => ({ id, title, dueDate }));

    return { studentId, practices };
  } catch {
    return { error: "failed to read data file" };
  }
}

// Maps each tool name to its function.
export const TOOLS = {
  get_student_by_name,
  get_student_summary,
  get_pending_practices,
};

// Function-calling definitions for the tools above.
export const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_student_by_name",
      description:
        "Finds a student by their first name, ignoring case and accents. Use this first to look up a student's id before calling get_student_summary or get_pending_practices.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: {
            type: "string",
            description: "The student's first name.",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_student_summary",
      description:
        "Returns how many practices a student has delivered on time, delivered late, and left pending. Use this to summarize a student's progress. The studentId must be obtained with get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description: "The id of the student, obtained with get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_pending_practices",
      description:
        "Lists the practices a student has not delivered yet, with their id, title and due date. Use this to see what a student still owes. The studentId must be obtained with get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description: "The id of the student, obtained with get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
];

export { get_student_by_name, get_student_summary, get_pending_practices };