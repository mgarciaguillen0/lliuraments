// Pure logic for the Lliuraments app: no DOM, no fetch, no Node APIs.
// Used by the page (webs/main.js) and by the tests (tests/lliuraments.test.mjs).

// Parse a "YYYY-MM-DD" string into a UTC midnight timestamp.
// Returns NaN when the string is not a valid calendar date.
export function parseDateUTC(str) {
  if (typeof str !== "string") return NaN;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
  if (!match) return NaN;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return NaN;
  const timestamp = Date.UTC(year, month - 1, day);
  // Reject impossible calendar dates such as 2026-02-30 (Date.UTC rolls them over).
  const rolled = new Date(timestamp);
  if (
    rolled.getUTCFullYear() !== year ||
    rolled.getUTCMonth() !== month - 1 ||
    rolled.getUTCDate() !== day
  ) {
    return NaN;
  }
  return timestamp;
}

// Format a timestamp as "DD/MM/YYYY" for display.
export function formatDate(timestamp) {
  if (!Number.isFinite(timestamp)) return "";
  const date = new Date(timestamp);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = String(date.getUTCFullYear());
  return `${day}/${month}/${year}`;
}

// Status of one (student, practice) pair:
// "on-time" when the delivery date is on or before the due date,
// "late" when it is after, "pending" when there is no delivery.
// Dates are compared as UTC midnights, never with new Date(str).
export function statusOf(delivery, practice) {
  if (!delivery || !practice) return "pending";
  const deliveryTime = parseDateUTC(delivery.date);
  const dueTime = parseDateUTC(practice.dueDate);
  if (!Number.isFinite(deliveryTime) || !Number.isFinite(dueTime)) {
    return "pending";
  }
  return deliveryTime <= dueTime ? "on-time" : "late";
}

// Integer days from today to the practice due date, as UTC midnights.
// Negative when the due date has passed, zero when it is today.
export function daysLeft(practice, today) {
  const dueTime = parseDateUTC(practice.dueDate);
  const todayTime = parseDateUTC(today);
  if (!Number.isFinite(dueTime) || !Number.isFinite(todayTime)) return NaN;
  return Math.round((dueTime - todayTime) / 86400000);
}

// Validate the body of a delivery mark: body.date must be a non-blank
// string in YYYY-MM-DD format. Returns { ok: true, date } when valid,
// { ok: false, error } otherwise.
export function validateDelivery(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "date is required" };
  }
  const date = body.date;
  if (typeof date !== "string" || date.trim() === "") {
    return { ok: false, error: "date is required" };
  }
  if (!Number.isFinite(parseDateUTC(date))) {
    return { ok: false, error: "date must be in YYYY-MM-DD format" };
  }
  return { ok: true, date: date.trim() };
}

// Set the delivery for the pair (studentId, practiceId) to date,
// replacing any existing one. Returns new data; never mutates the input.
export function upsertDelivery(data, studentId, practiceId, date) {
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  const index = deliveries.findIndex(
    (delivery) =>
      delivery.studentId === studentId && delivery.practiceId === practiceId
  );
  const nextDeliveries = deliveries.map((delivery) => ({ ...delivery }));
  if (index >= 0) {
    nextDeliveries[index] = { ...nextDeliveries[index], date };
  } else {
    nextDeliveries.push({ studentId, practiceId, date });
  }
  return {
    practices: Array.isArray(data.practices) ? [...data.practices] : [],
    students: Array.isArray(data.students) ? [...data.students] : [],
    deliveries: nextDeliveries,
  };
}

// Remove the delivery for the pair (studentId, practiceId).
// Returns new data; never mutates the input.
export function removeDelivery(data, studentId, practiceId) {
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  const nextDeliveries = deliveries
    .filter(
      (delivery) =>
        !(
          delivery.studentId === studentId &&
          delivery.practiceId === practiceId
        )
    )
    .map((delivery) => ({ ...delivery }));
  return {
    practices: Array.isArray(data.practices) ? [...data.practices] : [],
    students: Array.isArray(data.students) ? [...data.students] : [],
    deliveries: nextDeliveries,
  };
}

// Validate the body of a student: body.name must be a non-blank string,
// body.group must be absent or a string no longer than 40 characters,
// and body.observations must be absent or a string no longer than 200
// characters. Returns { ok: true, name, group, observations } when valid
// (group and observations are "" when absent), { ok: false, error }
// otherwise.
export function validateStudent(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "name is required" };
  }
  const name = body.name;
  if (typeof name !== "string" || name.trim() === "") {
    return { ok: false, error: "name is required" };
  }
  const group = body.group;
  if (group !== undefined && group !== null) {
    if (typeof group !== "string") {
      return { ok: false, error: "group must be a string" };
    }
    if (group.length > 40) {
      return { ok: false, error: "group must be at most 40 characters" };
    }
  }
  const observations = body.observations;
  if (observations !== undefined && observations !== null) {
    if (typeof observations !== "string") {
      return { ok: false, error: "observations must be a string" };
    }
    if (observations.length > 200) {
      return { ok: false, error: "observations must be at most 200 characters" };
    }
  }
  return {
    ok: true,
    name: name.trim(),
    group: group ?? "",
    observations: (observations ?? "").trim(),
  };
}

// Append a student with the next id. Returns new data; never mutates
// the input.
export function addStudent(data, name, group, observations = "") {
  const students = Array.isArray(data.students) ? data.students : [];
  const id = nextId(students);
  return {
    practices: Array.isArray(data.practices) ? [...data.practices] : [],
    students: [
      ...students.map((student) => ({ ...student })),
      { id, name, group, observations },
    ],
    deliveries: Array.isArray(data.deliveries)
      ? data.deliveries.map((delivery) => ({ ...delivery }))
      : [],
  };
}

// Replace the name, group and observations of the student with the given
// id. When the id does not exist, the data is returned unchanged. Returns
// new data; never mutates the input.
export function updateStudent(data, id, name, group, observations = "") {
  const students = Array.isArray(data.students) ? data.students : [];
  const index = students.findIndex((student) => student.id === id);
  if (index < 0) {
    return {
      practices: Array.isArray(data.practices) ? [...data.practices] : [],
      students: students.map((student) => ({ ...student })),
      deliveries: Array.isArray(data.deliveries)
        ? data.deliveries.map((delivery) => ({ ...delivery }))
        : [],
    };
  }
  const nextStudents = students.map((student) => ({ ...student }));
  nextStudents[index] = { ...nextStudents[index], name, group, observations };
  return {
    practices: Array.isArray(data.practices) ? [...data.practices] : [],
    students: nextStudents,
    deliveries: Array.isArray(data.deliveries)
      ? data.deliveries.map((delivery) => ({ ...delivery }))
      : [],
  };
}

// Remove the student with the given id and every delivery whose
// studentId is that id. Returns new data; never mutates the input.
export function removeStudent(data, id) {
  const students = Array.isArray(data.students) ? data.students : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  return {
    practices: Array.isArray(data.practices) ? [...data.practices] : [],
    students: students
      .filter((student) => student.id !== id)
      .map((student) => ({ ...student })),
    deliveries: deliveries
      .filter((delivery) => delivery.studentId !== id)
      .map((delivery) => ({ ...delivery })),
  };
}

// Validate the body of a practice: body.title must be a non-blank string
// and body.dueDate a non-blank string in YYYY-MM-DD format.
// Returns { ok: true, title, dueDate } when valid, { ok: false, error }
// otherwise.
export function validatePractice(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "title is required" };
  }
  const title = body.title;
  if (typeof title !== "string" || title.trim() === "") {
    return { ok: false, error: "title is required" };
  }
  const dueDate = body.dueDate;
  if (typeof dueDate !== "string" || dueDate.trim() === "") {
    return { ok: false, error: "dueDate is required" };
  }
  if (!Number.isFinite(parseDateUTC(dueDate))) {
    return { ok: false, error: "dueDate must be in YYYY-MM-DD format" };
  }
  return { ok: true, title: title.trim(), dueDate: dueDate.trim() };
}

// Append a practice with the next id. Returns new data; never mutates
// the input.
export function addPractice(data, title, dueDate) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const id = nextId(practices);
  return {
    practices: [
      ...practices.map((practice) => ({ ...practice })),
      { id, title, dueDate },
    ],
    students: Array.isArray(data.students)
      ? data.students.map((student) => ({ ...student }))
      : [],
    deliveries: Array.isArray(data.deliveries)
      ? data.deliveries.map((delivery) => ({ ...delivery }))
      : [],
  };
}

// Replace the title and dueDate of the practice with the given id. When
// the id does not exist, the data is returned unchanged. Returns new
// data; never mutates the input.
export function updatePractice(data, id, title, dueDate) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const index = practices.findIndex((practice) => practice.id === id);
  if (index < 0) {
    return {
      practices: practices.map((practice) => ({ ...practice })),
      students: Array.isArray(data.students)
        ? data.students.map((student) => ({ ...student }))
        : [],
      deliveries: Array.isArray(data.deliveries)
        ? data.deliveries.map((delivery) => ({ ...delivery }))
        : [],
    };
  }
  const nextPractices = practices.map((practice) => ({ ...practice }));
  nextPractices[index] = { ...nextPractices[index], title, dueDate };
  return {
    practices: nextPractices,
    students: Array.isArray(data.students)
      ? data.students.map((student) => ({ ...student }))
      : [],
    deliveries: Array.isArray(data.deliveries)
      ? data.deliveries.map((delivery) => ({ ...delivery }))
      : [],
  };
}

// Remove the practice with the given id and every delivery whose
// practiceId is that id. Returns new data; never mutates the input.
export function removePractice(data, id) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  return {
    practices: practices
      .filter((practice) => practice.id !== id)
      .map((practice) => ({ ...practice })),
    students: Array.isArray(data.students)
      ? data.students.map((student) => ({ ...student }))
      : [],
    deliveries: deliveries
      .filter((delivery) => delivery.practiceId !== id)
      .map((delivery) => ({ ...delivery })),
  };
}

// Max(id) + 1 over the list, or 1 when the list is empty.
export function nextId(list) {
  let max = 0;
  for (const item of list) {
    if (Number.isFinite(item.id) && item.id > max) max = item.id;
  }
  return max + 1;
}

// Unique, sorted, non-empty group values from data.students, as an
// array of strings. Students without a group are ignored.
export function groupOptions(data) {
  const students = Array.isArray(data.students) ? data.students : [];
  const groups = new Set();
  for (const student of students) {
    const group = student.group;
    if (typeof group === "string" && group.trim() !== "") {
      groups.add(group);
    }
  }
  return [...groups].sort();
}

// New snapshot with only the students whose group matches group, and
// only the deliveries whose studentId belongs to those students. When
// group is "" (or absent) it returns all students and all deliveries.
// Practices are always kept. Never mutates the input.
export function filterByGroup(data, group) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const students = Array.isArray(data.students) ? data.students : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];

  if (group === "" || group === undefined || group === null) {
    return {
      practices: practices.map((practice) => ({ ...practice })),
      students: students.map((student) => ({ ...student })),
      deliveries: deliveries.map((delivery) => ({ ...delivery })),
    };
  }

  const matching = students.filter((student) => student.group === group);
  const matchingIds = new Set(matching.map((student) => student.id));
  return {
    practices: practices.map((practice) => ({ ...practice })),
    students: matching.map((student) => ({ ...student })),
    deliveries: deliveries
      .filter((delivery) => matchingIds.has(delivery.studentId))
      .map((delivery) => ({ ...delivery })),
  };
}

// New snapshot with only the students whose name contains query as a
// case-insensitive substring, and only the deliveries whose studentId
// belongs to those students. When query is "" (or absent) it returns all
// students and all deliveries. Practices are always kept. The original
// order is preserved. Never mutates the input.
export function filterStudentsByName(data, query) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const students = Array.isArray(data.students) ? data.students : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];

  if (query === "" || query === undefined || query === null) {
    return {
      practices: practices.map((practice) => ({ ...practice })),
      students: students.map((student) => ({ ...student })),
      deliveries: deliveries.map((delivery) => ({ ...delivery })),
    };
  }

  const needle = String(query).toLowerCase();
  const matching = students.filter((student) =>
    String(student.name ?? "").toLowerCase().includes(needle)
  );
  const matchingIds = new Set(matching.map((student) => student.id));
  return {
    practices: practices.map((practice) => ({ ...practice })),
    students: matching.map((student) => ({ ...student })),
    deliveries: deliveries
      .filter((delivery) => matchingIds.has(delivery.studentId))
      .map((delivery) => ({ ...delivery })),
  };
}

// Build the grid model: one row per student, one column per practice,
// each cell carrying its status, plus per-student totals and
// per-practice percentage. A practice with no deliveries yields rate: 0.
export function buildViewModel(data) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const students = Array.isArray(data.students) ? data.students : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];

  // Index deliveries by the pair (studentId, practiceId).
  const deliveryByPair = new Map();
  for (const delivery of deliveries) {
    deliveryByPair.set(`${delivery.studentId}:${delivery.practiceId}`, delivery);
  }

  const rows = students.map((student) => {
    const cells = practices.map((practice) => {
      const delivery =
        deliveryByPair.get(`${student.id}:${practice.id}`) ?? null;
      return {
        studentId: student.id,
        practiceId: practice.id,
        status: statusOf(delivery, practice),
        date: delivery ? delivery.date : null,
      };
    });
    const onTime = cells.filter((cell) => cell.status === "on-time").length;
    const late = cells.filter((cell) => cell.status === "late").length;
    const pending = cells.filter((cell) => cell.status === "pending").length;
    return {
      id: student.id,
      name: student.name,
      group: student.group,
      observations: student.observations ?? "",
      cells,
      totals: { onTime, late, pending },
    };
  });

  const columns = practices.map((practice) => {
    let delivered = 0;
    for (const row of rows) {
      const cell = row.cells.find(
        (candidate) => candidate.practiceId === practice.id
      );
      if (cell && cell.status !== "pending") delivered += 1;
    }
    const total = rows.length;
    const rate = total === 0 ? 0 : Math.round((delivered / total) * 100);
    return {
      id: practice.id,
      title: practice.title,
      dueDate: practice.dueDate,
      delivered,
      total,
      rate,
    };
  });

  return { rows, columns };
}