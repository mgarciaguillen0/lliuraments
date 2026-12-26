// Unit tests for the pure logic in webs/lliuraments.js.

import test from "node:test";
import assert from "node:assert/strict";

import {
  statusOf,
  daysLeft,
  nextId,
  buildViewModel,
  parseDateUTC,
  formatDate,
  validateDelivery,
  upsertDelivery,
  removeDelivery,
  validateStudent,
  addStudent,
  updateStudent,
  removeStudent,
  validatePractice,
  addPractice,
  updatePractice,
  removePractice,
  groupOptions,
  filterByGroup,
  filterStudentsByName,
} from "../webs/lliuraments.js";

test("statusOf: on-time when the delivery is before the due date", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  const delivery = { studentId: 1, practiceId: 1, date: "2026-09-23" };
  assert.equal(statusOf(delivery, practice), "on-time");
});

test("statusOf: late when the delivery is after the due date", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  const delivery = { studentId: 1, practiceId: 1, date: "2026-09-25" };
  assert.equal(statusOf(delivery, practice), "late");
});

test("statusOf: pending when there is no delivery", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  assert.equal(statusOf(null, practice), "pending");
  assert.equal(statusOf(undefined, practice), "pending");
});

test("statusOf: exact due-date boundary is on-time", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  const delivery = { studentId: 1, practiceId: 1, date: "2026-09-24" };
  assert.equal(statusOf(delivery, practice), "on-time");
});

test("statusOf: one day past the due date is late", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  const delivery = { studentId: 1, practiceId: 1, date: "2026-09-25" };
  assert.equal(statusOf(delivery, practice), "late");
});

test("statusOf: invalid date string is pending", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  assert.equal(statusOf({ date: "24/09/2026" }, practice), "pending");
  assert.equal(statusOf({ date: "not-a-date" }, practice), "pending");
  assert.equal(statusOf({ date: "" }, practice), "pending");
  assert.equal(statusOf({ date: "2026-02-30" }, practice), "pending");
  assert.equal(statusOf({ date: null }, practice), "pending");
});

test("daysLeft: negative when the due date has passed", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  assert.equal(daysLeft(practice, "2026-10-04"), -10);
});

test("daysLeft: zero when the due date is today", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-09-24" };
  assert.equal(daysLeft(practice, "2026-09-24"), 0);
});

test("daysLeft: positive when the due date is in the future", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-10-08" };
  assert.equal(daysLeft(practice, "2026-10-01"), 7);
});

test("daysLeft: identical results at UTC+12 and UTC-5", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-10-08" };
  const today = "2026-10-01";
  const originalTz = process.env.TZ;
  try {
    process.env.TZ = "Etc/GMT-12"; // UTC+12
    const atPlus12 = daysLeft(practice, today);
    process.env.TZ = "Etc/GMT+5"; // UTC-5
    const atMinus5 = daysLeft(practice, today);
    assert.equal(atPlus12, 7);
    assert.equal(atMinus5, 7);
    assert.equal(atPlus12, atMinus5);
  } finally {
    if (originalTz === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = originalTz;
    }
  }
});

test("nextId: 1 for an empty list", () => {
  assert.equal(nextId([]), 1);
});

test("nextId: max(id) + 1 over a list with gaps", () => {
  assert.equal(nextId([{ id: 2 }, { id: 5 }, { id: 3 }]), 6);
  assert.equal(nextId([{ id: 7 }]), 8);
});

test("buildViewModel: a late delivery is counted once in late, not in onTime", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-25" }],
  };
  const model = buildViewModel(data);
  assert.equal(model.rows.length, 1);
  assert.deepEqual(model.rows[0].totals, { onTime: 0, late: 1, pending: 0 });
  assert.equal(model.rows[0].cells[0].status, "late");
});

test("buildViewModel: a practice with no deliveries yields rate: 0", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [],
  };
  const model = buildViewModel(data);
  assert.equal(model.columns[0].rate, 0);
  assert.equal(model.columns[0].delivered, 0);
  assert.equal(model.rows[0].totals.pending, 1);
});

test("buildViewModel: rates and totals over a mixed grid", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-09-24" },
      { id: 2, title: "P2", dueDate: "2026-10-08" },
    ],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" }, // on-time
      { studentId: 1, practiceId: 2, date: "2026-10-09" }, // late
      { studentId: 2, practiceId: 1, date: "2026-09-24" }, // on-time (boundary)
      // student 2, practice 2: pending
    ],
  };
  const model = buildViewModel(data);
  assert.equal(model.rows.length, 2);
  assert.equal(model.columns.length, 2);
  assert.deepEqual(model.rows[0].totals, { onTime: 1, late: 1, pending: 0 });
  assert.deepEqual(model.rows[1].totals, { onTime: 1, late: 0, pending: 1 });
  assert.equal(model.columns[0].delivered, 2);
  assert.equal(model.columns[0].rate, 100);
  assert.equal(model.columns[1].delivered, 1);
  assert.equal(model.columns[1].rate, 50);
});

test("buildViewModel: rows carry the observations, defaulting to an empty string", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ada", group: "DAM-1", observations: "Very good" },
      { id: 2, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [],
  };
  const model = buildViewModel(data);
  assert.equal(model.rows[0].observations, "Very good");
  assert.equal(model.rows[1].observations, "");
});

test("parseDateUTC: parses YYYY-MM-DD as UTC midnight", () => {
  assert.equal(parseDateUTC("2026-09-24"), Date.UTC(2026, 8, 24));
  assert.ok(Number.isNaN(parseDateUTC("24/09/2026")));
  assert.ok(Number.isNaN(parseDateUTC("2026-13-01")));
  assert.ok(Number.isNaN(parseDateUTC("2026-00-10")));
  assert.ok(Number.isNaN(parseDateUTC("2026-09-31")));
});

test("formatDate: renders DD/MM/YYYY", () => {
  assert.equal(formatDate(Date.UTC(2026, 2, 5)), "05/03/2026");
  assert.equal(formatDate(Date.UTC(2026, 8, 24)), "24/09/2026");
});

test("validateDelivery: a valid date is accepted", () => {
  const result = validateDelivery({ date: "2026-09-24" });
  assert.deepEqual(result, { ok: true, date: "2026-09-24" });
});

test("validateDelivery: a missing date is rejected", () => {
  const result = validateDelivery({});
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, "string");
  assert.ok(result.error.length > 0);
});

test("validateDelivery: a blank date is rejected", () => {
  assert.equal(validateDelivery({ date: "" }).ok, false);
  assert.equal(validateDelivery({ date: "   " }).ok, false);
  assert.equal(validateDelivery({ date: null }).ok, false);
  assert.equal(validateDelivery({ date: 20260924 }).ok, false);
  assert.equal(validateDelivery(null).ok, false);
});

test("validateDelivery: a wrong format is rejected", () => {
  assert.equal(validateDelivery({ date: "24/09/2026" }).ok, false);
  assert.equal(validateDelivery({ date: "2026-9-24" }).ok, false);
  assert.equal(validateDelivery({ date: "not-a-date" }).ok, false);
  assert.equal(validateDelivery({ date: "2026-13-01" }).ok, false);
  assert.equal(validateDelivery({ date: "2026-02-30" }).ok, false);
});

test("upsertDelivery: sets a new delivery for the pair", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [],
  };
  const updated = upsertDelivery(data, 1, 1, "2026-09-23");
  assert.deepEqual(updated.deliveries, [
    { studentId: 1, practiceId: 1, date: "2026-09-23" },
  ]);
  assert.deepEqual(updated.practices, data.practices);
  assert.deepEqual(updated.students, data.students);
});

test("upsertDelivery: replaces an existing delivery for the pair", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const updated = upsertDelivery(data, 1, 1, "2026-09-30");
  assert.equal(updated.deliveries.length, 2);
  assert.deepEqual(updated.deliveries[0], {
    studentId: 1,
    practiceId: 1,
    date: "2026-09-30",
  });
  // The other pair is untouched.
  assert.deepEqual(updated.deliveries[1], {
    studentId: 2,
    practiceId: 1,
    date: "2026-09-29",
  });
});

test("upsertDelivery: does not mutate the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  upsertDelivery(data, 1, 1, "2026-09-30");
  upsertDelivery(data, 2, 1, "2026-10-01");
  assert.deepEqual(data, snapshot);
});

test("removeDelivery: removes the delivery for the pair", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const updated = removeDelivery(data, 1, 1);
  assert.deepEqual(updated.deliveries, [
    { studentId: 2, practiceId: 1, date: "2026-09-29" },
  ]);
  assert.deepEqual(updated.practices, data.practices);
  assert.deepEqual(updated.students, data.students);
});

test("removeDelivery: leaves the data unchanged when the pair does not exist", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const updated = removeDelivery(data, 2, 2);
  assert.deepEqual(updated.deliveries, data.deliveries);
  assert.deepEqual(updated.practices, data.practices);
  assert.deepEqual(updated.students, data.students);
});

test("removeDelivery: does not mutate the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  removeDelivery(data, 1, 1);
  removeDelivery(data, 2, 2);
  assert.deepEqual(data, snapshot);
});

test("validateStudent: a valid name and group are accepted", () => {
  const result = validateStudent({ name: "Ada Lovelace", group: "DAM-1" });
  assert.deepEqual(result, {
    ok: true,
    name: "Ada Lovelace",
    group: "DAM-1",
    observations: "",
  });
});

test("validateStudent: an absent group becomes an empty string", () => {
  const result = validateStudent({ name: "Ada Lovelace" });
  assert.deepEqual(result, {
    ok: true,
    name: "Ada Lovelace",
    group: "",
    observations: "",
  });
});

test("validateStudent: a missing name is rejected", () => {
  const result = validateStudent({ group: "DAM-1" });
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, "string");
  assert.ok(result.error.length > 0);
});

test("validateStudent: a blank name is rejected", () => {
  assert.equal(validateStudent({ name: "" }).ok, false);
  assert.equal(validateStudent({ name: "   " }).ok, false);
  assert.equal(validateStudent({ name: null }).ok, false);
  assert.equal(validateStudent({ name: 42 }).ok, false);
  assert.equal(validateStudent(null).ok, false);
});

test("validateStudent: a group longer than 40 characters is rejected", () => {
  assert.equal(validateStudent({ name: "Ada", group: "a".repeat(41) }).ok, false);
  // Exactly 40 characters is accepted.
  const result = validateStudent({ name: "Ada", group: "a".repeat(40) });
  assert.deepEqual(result, {
    ok: true,
    name: "Ada",
    group: "a".repeat(40),
    observations: "",
  });
});

test("validateStudent: observations are accepted, trimmed and defaulted", () => {
  const result = validateStudent({
    name: "Ada Lovelace",
    group: "DAM-1",
    observations: "  Very good progress  ",
  });
  assert.deepEqual(result, {
    ok: true,
    name: "Ada Lovelace",
    group: "DAM-1",
    observations: "Very good progress",
  });
  // Absent or null observations become an empty string.
  assert.equal(validateStudent({ name: "Ada" }).observations, "");
  assert.equal(validateStudent({ name: "Ada", observations: null }).observations, "");
});

test("validateStudent: observations longer than 200 characters are rejected", () => {
  assert.equal(
    validateStudent({ name: "Ada", observations: "a".repeat(201) }).ok,
    false
  );
  // Exactly 200 characters is accepted.
  const result = validateStudent({ name: "Ada", observations: "a".repeat(200) });
  assert.equal(result.ok, true);
  assert.equal(result.observations, "a".repeat(200));
});

test("validateStudent: non-string observations are rejected", () => {
  assert.equal(validateStudent({ name: "Ada", observations: 42 }).ok, false);
  assert.equal(validateStudent({ name: "Ada", observations: {} }).ok, false);
});

test("addStudent: appends the student with the next id", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 3, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [],
  };
  const updated = addStudent(data, "Grace Hopper", "DAM-2");
  assert.equal(updated.students.length, 3);
  assert.deepEqual(updated.students[2], {
    id: 4,
    name: "Grace Hopper",
    group: "DAM-2",
    observations: "",
  });
  assert.deepEqual(updated.practices, data.practices);
  assert.deepEqual(updated.deliveries, data.deliveries);
});

test("addStudent: stores the observations when given", () => {
  const data = {
    practices: [],
    students: [],
    deliveries: [],
  };
  const updated = addStudent(data, "Grace Hopper", "DAM-2", "Needs support");
  assert.deepEqual(updated.students[0], {
    id: 1,
    name: "Grace Hopper",
    group: "DAM-2",
    observations: "Needs support",
  });
});

test("addStudent: does not mutate the input", () => {
  const data = {
    practices: [],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  addStudent(data, "Grace Hopper", "DAM-2");
  assert.deepEqual(data, snapshot);
});

test("updateStudent: replaces the name and group of the matching student", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const updated = updateStudent(data, 1, "Ada Lovelace", "DAM-2");
  assert.deepEqual(updated.students[0], {
    id: 1,
    name: "Ada Lovelace",
    group: "DAM-2",
    observations: "",
  });
  // The other student is untouched.
  assert.deepEqual(updated.students[1], { id: 2, name: "Alan", group: "DAM-1" });
  assert.deepEqual(updated.deliveries, data.deliveries);
});

test("updateStudent: replaces the observations of the matching student", () => {
  const data = {
    practices: [],
    students: [
      { id: 1, name: "Ada", group: "DAM-1", observations: "Old note" },
      { id: 2, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [],
  };
  const updated = updateStudent(data, 1, "Ada", "DAM-1", "New note");
  assert.deepEqual(updated.students[0], {
    id: 1,
    name: "Ada",
    group: "DAM-1",
    observations: "New note",
  });
  // The other student is untouched.
  assert.deepEqual(updated.students[1], { id: 2, name: "Alan", group: "DAM-1" });
});

test("updateStudent: leaves the data unchanged when the id does not exist", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const updated = updateStudent(data, 999, "Grace Hopper", "DAM-2");
  assert.deepEqual(updated.students, data.students);
  assert.deepEqual(updated.practices, data.practices);
  assert.deepEqual(updated.deliveries, data.deliveries);
});

test("updateStudent: does not mutate the input", () => {
  const data = {
    practices: [],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  updateStudent(data, 1, "Ada Lovelace", "DAM-2");
  updateStudent(data, 999, "Grace Hopper", "DAM-2");
  assert.deepEqual(data, snapshot);
});

test("removeStudent: removes the student and its deliveries", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const updated = removeStudent(data, 1);
  assert.deepEqual(updated.students, [{ id: 2, name: "Alan", group: "DAM-1" }]);
  assert.deepEqual(updated.deliveries, [
    { studentId: 2, practiceId: 1, date: "2026-09-29" },
  ]);
  assert.deepEqual(updated.practices, data.practices);
});

test("removeStudent: does not mutate the input", () => {
  const data = {
    practices: [],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  removeStudent(data, 1);
  removeStudent(data, 999);
  assert.deepEqual(data, snapshot);
});

test("validatePractice: a valid title and dueDate are accepted", () => {
  const result = validatePractice({
    title: "Pràctica 1",
    dueDate: "2026-09-24",
  });
  assert.deepEqual(result, {
    ok: true,
    title: "Pràctica 1",
    dueDate: "2026-09-24",
  });
});

test("validatePractice: a missing title is rejected", () => {
  const result = validatePractice({ dueDate: "2026-09-24" });
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, "string");
  assert.ok(result.error.length > 0);
});

test("validatePractice: a blank title is rejected", () => {
  assert.equal(validatePractice({ title: "" }).ok, false);
  assert.equal(validatePractice({ title: "   " }).ok, false);
  assert.equal(validatePractice({ title: null }).ok, false);
  assert.equal(validatePractice({ title: 42 }).ok, false);
  assert.equal(validatePractice(null).ok, false);
});

test("validatePractice: a missing dueDate is rejected", () => {
  const result = validatePractice({ title: "Pràctica 1" });
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, "string");
  assert.ok(result.error.length > 0);
});

test("validatePractice: a blank dueDate is rejected", () => {
  assert.equal(validatePractice({ title: "P1", dueDate: "" }).ok, false);
  assert.equal(validatePractice({ title: "P1", dueDate: "   " }).ok, false);
  assert.equal(validatePractice({ title: "P1", dueDate: null }).ok, false);
  assert.equal(validatePractice({ title: "P1", dueDate: 42 }).ok, false);
});

test("validatePractice: a dueDate in the wrong format is rejected", () => {
  assert.equal(validatePractice({ title: "P1", dueDate: "24/09/2026" }).ok, false);
  assert.equal(validatePractice({ title: "P1", dueDate: "2026-9-24" }).ok, false);
  assert.equal(validatePractice({ title: "P1", dueDate: "not a date" }).ok, false);
  // A valid YYYY-MM-DD date is accepted.
  const result = validatePractice({ title: "P1", dueDate: "2026-09-24" });
  assert.equal(result.ok, true);
});

test("addPractice: appends the practice with the next id", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-09-24" },
      { id: 3, title: "P3", dueDate: "2026-10-08" },
    ],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [],
  };
  const updated = addPractice(data, "P4", "2026-11-05");
  assert.equal(updated.practices.length, 3);
  assert.deepEqual(updated.practices[2], {
    id: 4,
    title: "P4",
    dueDate: "2026-11-05",
  });
  assert.deepEqual(updated.students, data.students);
  assert.deepEqual(updated.deliveries, data.deliveries);
});

test("addPractice: does not mutate the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  addPractice(data, "P2", "2026-10-08");
  assert.deepEqual(data, snapshot);
});

test("updatePractice: replaces the title and dueDate of the matching practice", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-09-24" },
      { id: 2, title: "P2", dueDate: "2026-10-08" },
    ],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const updated = updatePractice(data, 1, "P1 bis", "2026-09-30");
  assert.deepEqual(updated.practices[0], {
    id: 1,
    title: "P1 bis",
    dueDate: "2026-09-30",
  });
  // The other practice is untouched.
  assert.deepEqual(updated.practices[1], {
    id: 2,
    title: "P2",
    dueDate: "2026-10-08",
  });
  assert.deepEqual(updated.deliveries, data.deliveries);
});

test("updatePractice: leaves the data unchanged when the id does not exist", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const updated = updatePractice(data, 999, "P2", "2026-10-08");
  assert.deepEqual(updated.practices, data.practices);
  assert.deepEqual(updated.students, data.students);
  assert.deepEqual(updated.deliveries, data.deliveries);
});

test("updatePractice: does not mutate the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [],
    deliveries: [],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  updatePractice(data, 1, "P1 bis", "2026-09-30");
  updatePractice(data, 999, "P2", "2026-10-08");
  assert.deepEqual(data, snapshot);
});

test("removePractice: removes the practice and its deliveries", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-09-24" },
      { id: 2, title: "P2", dueDate: "2026-10-08" },
    ],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "DAM-1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
      { studentId: 1, practiceId: 2, date: "2026-10-07" },
    ],
  };
  const updated = removePractice(data, 1);
  assert.deepEqual(updated.practices, [
    { id: 2, title: "P2", dueDate: "2026-10-08" },
  ]);
  // Every delivery of practice 1 is gone; the one of practice 2 remains.
  assert.deepEqual(updated.deliveries, [
    { studentId: 1, practiceId: 2, date: "2026-10-07" },
  ]);
  assert.deepEqual(updated.students, data.students);
});

test("removePractice: does not mutate the input", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-09-24" },
      { id: 2, title: "P2", dueDate: "2026-10-08" },
    ],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 1, practiceId: 2, date: "2026-10-07" },
    ],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  removePractice(data, 1);
  removePractice(data, 999);
  assert.deepEqual(data, snapshot);
});

// groupOptions

test("groupOptions: returns the unique, sorted, non-empty groups", () => {
  const data = {
    practices: [],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "SMX-2" },
      { id: 3, name: "Ava", group: "DAM-1" },
      { id: 4, name: "Adel", group: "DAM-2" },
    ],
    deliveries: [],
  };
  assert.deepEqual(groupOptions(data), ["DAM-1", "DAM-2", "SMX-2"]);
});

test("groupOptions: ignores empty, blank, and missing groups", () => {
  const data = {
    practices: [],
    students: [
      { id: 1, name: "Ada", group: "" },
      { id: 2, name: "Alan", group: "   " },
      { id: 3, name: "Ava" },
      { id: 4, name: "Adel", group: null },
      { id: 5, name: "Adam", group: "SMX-1" },
    ],
    deliveries: [],
  };
  assert.deepEqual(groupOptions(data), ["SMX-1"]);
});

test("groupOptions: returns an empty array when there are no students", () => {
  assert.deepEqual(groupOptions({ practices: [], students: [], deliveries: [] }), []);
});

// filterByGroup

test("filterByGroup: keeps only the students of the group and their deliveries", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-09-24" },
      { id: 2, title: "P2", dueDate: "2026-10-08" },
    ],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "DAM-1" },
      { id: 3, name: "Ava", group: "SMX-2" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
      { studentId: 3, practiceId: 2, date: "2026-10-07" },
    ],
  };
  const filtered = filterByGroup(data, "DAM-1");
  assert.deepEqual(filtered.practices, data.practices);
  assert.deepEqual(filtered.students, [
    { id: 1, name: "Ada", group: "DAM-1" },
    { id: 2, name: "Alan", group: "DAM-1" },
  ]);
  // Only the deliveries of the students of the group remain.
  assert.deepEqual(filtered.deliveries, [
    { studentId: 1, practiceId: 1, date: "2026-09-23" },
    { studentId: 2, practiceId: 1, date: "2026-09-29" },
  ]);
});

test("filterByGroup: returns all students and deliveries for an empty group", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "SMX-2" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const filtered = filterByGroup(data, "");
  assert.deepEqual(filtered.practices, data.practices);
  assert.deepEqual(filtered.students, data.students);
  assert.deepEqual(filtered.deliveries, data.deliveries);
});

test("filterByGroup: returns no students or deliveries for an unknown group", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const filtered = filterByGroup(data, "SMX-9");
  assert.deepEqual(filtered.practices, data.practices);
  assert.deepEqual(filtered.students, []);
  assert.deepEqual(filtered.deliveries, []);
});

test("filterByGroup: does not mutate the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "SMX-2" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  filterByGroup(data, "DAM-1");
  filterByGroup(data, "");
  assert.deepEqual(data, snapshot);
});

// filterStudentsByName

test("filterStudentsByName: matches names case-insensitively as substrings", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ana", group: "DAM-1" },
      { id: 2, name: "ANNA", group: "DAM-1" },
      { id: 3, name: "Joana", group: "SMX-2" },
      { id: 4, name: "Pere", group: "SMX-2" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-24" },
      { studentId: 3, practiceId: 1, date: "2026-09-25" },
      { studentId: 4, practiceId: 1, date: "2026-09-26" },
    ],
  };
  // "ana" matches "Ana" and "Joana" but not "ANNA" (no "ana" substring).
  const filtered = filterStudentsByName(data, "ana");
  assert.deepEqual(filtered.students.map((student) => student.id), [1, 3]);
  // Only the deliveries of the matching students remain.
  assert.deepEqual(filtered.deliveries.map((delivery) => delivery.studentId), [
    1, 3,
  ]);
  assert.deepEqual(filtered.practices, data.practices);
  // The query is case-insensitive too: "ANNA" matches "Anna"-style names.
  const upper = filterStudentsByName(data, "ANNA");
  assert.deepEqual(upper.students.map((student) => student.id), [2]);
  assert.deepEqual(upper.deliveries.map((delivery) => delivery.studentId), [2]);
});

test("filterStudentsByName: an empty query returns all students and deliveries", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ada", group: "DAM-1" },
      { id: 2, name: "Alan", group: "SMX-2" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const filtered = filterStudentsByName(data, "");
  assert.deepEqual(filtered.practices, data.practices);
  assert.deepEqual(filtered.students, data.students);
  assert.deepEqual(filtered.deliveries, data.deliveries);
});

test("filterStudentsByName: no match returns empty students and deliveries", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [{ id: 1, name: "Ada", group: "DAM-1" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
  };
  const filtered = filterStudentsByName(data, "zzz");
  assert.deepEqual(filtered.practices, data.practices);
  assert.deepEqual(filtered.students, []);
  assert.deepEqual(filtered.deliveries, []);
});

test("filterStudentsByName: preserves the original order of students and deliveries", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 3, name: "Joana", group: "SMX-2" },
      { id: 1, name: "Ana", group: "DAM-1" },
      { id: 2, name: "ANNA", group: "DAM-1" },
      { id: 4, name: "Pere", group: "SMX-2" },
    ],
    deliveries: [
      { studentId: 4, practiceId: 1, date: "2026-09-26" },
      { studentId: 2, practiceId: 1, date: "2026-09-24" },
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 3, practiceId: 1, date: "2026-09-25" },
    ],
  };
  const filtered = filterStudentsByName(data, "ana");
  assert.deepEqual(filtered.students.map((student) => student.id), [3, 1]);
  assert.deepEqual(filtered.deliveries.map((delivery) => delivery.studentId), [
    1, 3,
  ]);
});

test("filterStudentsByName: does not mutate the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-09-24" }],
    students: [
      { id: 1, name: "Ana", group: "DAM-1" },
      { id: 2, name: "Pere", group: "SMX-2" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-23" },
      { studentId: 2, practiceId: 1, date: "2026-09-29" },
    ],
  };
  const snapshot = JSON.parse(JSON.stringify(data));
  filterStudentsByName(data, "ana");
  filterStudentsByName(data, "");
  assert.deepEqual(data, snapshot);
});