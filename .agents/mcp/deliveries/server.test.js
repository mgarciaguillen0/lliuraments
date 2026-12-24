import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidDate,
  getPendingPractices,
  validateAddDelivery,
  validateRemoveDelivery
} from "./server.js";

// Sample data used by the tests. The tests never read or modify
// data/lliuraments.json.
const sampleData = () => ({
  practices: [
    { id: 1, title: "Practice 1", dueDate: "2026-09-24" },
    { id: 2, title: "Practice 2", dueDate: "2026-10-08" },
    { id: 3, title: "Practice 3", dueDate: "2026-11-05" }
  ],
  students: [
    { id: 1, name: "Ada Lovelace", group: "DAM-1" },
    { id: 2, name: "Alan Turing", group: "DAM-1" },
    { id: 3, name: "Grace Hopper", group: "DAM-2" }
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-09-23" },
    { studentId: 1, practiceId: 2, date: "2026-10-08" },
    { studentId: 2, practiceId: 1, date: "2026-09-29" }
  ]
});

test("isValidDate accepts real YYYY-MM-DD dates", () => {
  assert.equal(isValidDate("2026-12-24"), true);
  assert.equal(isValidDate("2024-02-29"), true); // leap year
  assert.equal(isValidDate("2026-01-01"), true);
});

test("isValidDate rejects invalid dates and formats", () => {
  assert.equal(isValidDate("2026-02-30"), false); // February never has 30 days
  assert.equal(isValidDate("2025-02-29"), false); // not a leap year
  assert.equal(isValidDate("2026-13-01"), false); // month out of range
  assert.equal(isValidDate("2026-00-10"), false); // month out of range
  assert.equal(isValidDate("2026-12-25"), true);
  assert.equal(isValidDate("25-12-2026"), false); // wrong order
  assert.equal(isValidDate("2026-12"), false); // incomplete
  assert.equal(isValidDate("2026-12-25T00:00:00"), false); // extra time part
  assert.equal(isValidDate(""), false);
  assert.equal(isValidDate(null), false);
  assert.equal(isValidDate(20261224), false);
});

test("getPendingPractices returns the missing practices per student", () => {
  const pending = getPendingPractices(sampleData());
  assert.equal(pending.length, 3);
  assert.deepEqual(pending[0], {
    studentId: 1,
    name: "Ada Lovelace",
    group: "DAM-1",
    pending: [{ practiceId: 3, title: "Practice 3", dueDate: "2026-11-05" }]
  });
  assert.deepEqual(
    pending[1].pending.map((practice) => practice.practiceId),
    [2, 3]
  );
  assert.deepEqual(
    pending[2].pending.map((practice) => practice.practiceId),
    [1, 2, 3]
  );
});

test("getPendingPractices filters by group", () => {
  const pending = getPendingPractices(sampleData(), "DAM-2");
  assert.equal(pending.length, 1);
  assert.equal(pending[0].name, "Grace Hopper");
  assert.deepEqual(
    pending[0].pending.map((practice) => practice.practiceId),
    [1, 2, 3]
  );
});

test("getPendingPractices returns an empty list for an unknown group", () => {
  assert.deepEqual(getPendingPractices(sampleData(), "DAM-9"), []);
});

test("validateAddDelivery accepts a valid delivery", () => {
  assert.equal(
    validateAddDelivery(sampleData(), { studentId: 2, practiceId: 2, date: "2026-10-10" }),
    null
  );
});

test("validateAddDelivery rejects an unknown student", () => {
  const error = validateAddDelivery(sampleData(), {
    studentId: 99,
    practiceId: 1,
    date: "2026-10-10"
  });
  assert.match(error, /Student 99 does not exist/);
});

test("validateAddDelivery rejects an unknown practice", () => {
  const error = validateAddDelivery(sampleData(), {
    studentId: 1,
    practiceId: 99,
    date: "2026-10-10"
  });
  assert.match(error, /Practice 99 does not exist/);
});

test("validateAddDelivery rejects an invalid date", () => {
  const error = validateAddDelivery(sampleData(), {
    studentId: 1,
    practiceId: 3,
    date: "2026-02-30"
  });
  assert.match(error, /Invalid date/);
  assert.match(error, /YYYY-MM-DD/);
});

test("validateAddDelivery rejects a duplicated delivery", () => {
  const error = validateAddDelivery(sampleData(), {
    studentId: 1,
    practiceId: 1,
    date: "2026-09-23"
  });
  assert.match(error, /already delivered/);
});

test("validateRemoveDelivery accepts an existing delivery", () => {
  assert.equal(
    validateRemoveDelivery(sampleData(), { studentId: 1, practiceId: 1 }),
    null
  );
});

test("validateRemoveDelivery rejects a missing delivery", () => {
  const error = validateRemoveDelivery(sampleData(), { studentId: 1, practiceId: 3 });
  assert.match(error, /Delivery not found/);
  assert.match(error, /student 1/);
  assert.match(error, /practice 3/);
});