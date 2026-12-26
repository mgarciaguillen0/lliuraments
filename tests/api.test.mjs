// API tests: start createServer on port 0 with a temporary copy of the
// data, make requests with fetch, and close the server when done.
// No test modifies data/lliuraments.json.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { createServer } from "../server.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const REAL_DATA_FILE = path.join(REPO_ROOT, "data", "lliuraments.json");

const FIXTURE = {
  practices: [
    { id: 1, title: "Pràctica 1", dueDate: "2026-09-24" },
    { id: 2, title: "Pràctica 2", dueDate: "2026-10-08" },
  ],
  students: [
    { id: 1, name: "Ada Lovelace", group: "DAM-1" },
    { id: 2, name: "Alan Turing", group: "DAM-1" },
  ],
  deliveries: [{ studentId: 1, practiceId: 1, date: "2026-09-23" }],
};

// Start the server on port 0 with a temporary copy of the data and run
// the callback against its base URL. The server is always closed and
// the temporary file always removed afterwards.
async function withServer(run) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "lliuraments-api-"));
  const tempData = path.join(tempDir, "lliuraments.json");
  try {
    await fs.copyFile(REAL_DATA_FILE, tempData);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    // The real data file is gitignored; fall back to a fixture.
    await fs.writeFile(tempData, JSON.stringify(FIXTURE), "utf8");
  }

  const server = createServer(tempData);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await run(baseUrl, port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

// Start the server on port 0 with a fixed fixture (not a copy of the
// real data) so the write tests are deterministic. The server is always
// closed and the temporary file always removed afterwards.
async function withFixtureServer(run) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "lliuraments-api-"));
  const tempData = path.join(tempDir, "lliuraments.json");
  try {
    await fs.writeFile(tempData, JSON.stringify(FIXTURE), "utf8");
    const server = createServer(tempData);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      await run(baseUrl, tempData);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

// Raw HTTP GET that keeps the path exactly as given (fetch would
// normalize dot segments before sending).
function rawGet(port, requestPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: requestPath, method: "GET" },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode, body }));
      }
    );
    req.on("error", reject);
    req.end();
  });
}

test("GET /api/data responds 200 with the three arrays", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/data`, { cache: "no-store" });
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-type") ?? "",
      /application\/json/
    );
    const data = await response.json();
    assert.ok(Array.isArray(data.practices));
    assert.ok(Array.isArray(data.students));
    assert.ok(Array.isArray(data.deliveries));
    assert.ok(data.practices.length > 0);
    assert.ok(data.students.length > 0);
  });
});

test("an unknown path responds 404 with an error body", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/no-existeix`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.deepEqual(body, { error: "not found" });
  });
});

test("GET / responds 200 with text/html", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    const html = await response.text();
    assert.match(html, /<html lang="ca">/);
  });
});

test("GET /styles.css responds 200 with text/css", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/styles.css`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/css/);
  });
});

test("GET /main.js responds 200 with text/javascript", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/main.js`);
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-type") ?? "",
      /text\/javascript/
    );
  });
});

test("paths that escape webs/ are rejected", async () => {
  await withServer(async (baseUrl, port) => {
    // Raw request: the server must never serve files outside webs/.
    const dotDot = await rawGet(port, "/../server.js");
    assert.equal(dotDot.status, 404);
    assert.deepEqual(JSON.parse(dotDot.body), { error: "not found" });

    const encoded = await rawGet(port, "/..%2fserver.js");
    assert.equal(encoded.status, 404);
    assert.deepEqual(JSON.parse(encoded.body), { error: "not found" });
  });
});

test("PUT /api/deliveries marks a new delivery and responds 200 with the full updated data", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    // The pair (2, 2) has no delivery in the fixture: this marks it.
    const response = await fetch(`${baseUrl}/api/deliveries/2/2`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-10-09" }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(Array.isArray(data.practices));
    assert.ok(Array.isArray(data.students));
    assert.equal(data.deliveries.length, 2);
    assert.ok(
      data.deliveries.some(
        (delivery) =>
          delivery.studentId === 2 &&
          delivery.practiceId === 2 &&
          delivery.date === "2026-10-09"
      )
    );
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.deliveries, data.deliveries);
  });
});

test("PUT /api/deliveries corrects an existing date", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const response = await fetch(`${baseUrl}/api/deliveries/1/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-10-01" }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.deliveries.length, 1);
    assert.deepEqual(data.deliveries[0], {
      studentId: 1,
      practiceId: 1,
      date: "2026-10-01",
    });
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.deliveries, data.deliveries);
  });
});

test("PUT /api/deliveries responds 400 on a malformed body and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");

    const cases = [
      JSON.stringify({}), // missing date
      JSON.stringify({ date: "" }), // blank date
      JSON.stringify({ date: "   " }), // blank date with spaces
      JSON.stringify({ date: "24/09/2026" }), // wrong format
      JSON.stringify({ date: "2026-9-24" }), // wrong format
      "{ not json", // malformed JSON
    ];
    for (const body of cases) {
      const response = await fetch(`${baseUrl}/api/deliveries/1/1`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body,
      });
      assert.equal(response.status, 400);
      const error = await response.json();
      assert.equal(typeof error.error, "string");
      assert.ok(error.error.length > 0);
    }

    // Nothing changed on disk.
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("PUT /api/deliveries responds 404 when the studentId does not exist", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/deliveries/999/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-09-25" }),
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("PUT /api/deliveries responds 404 when the practiceId does not exist", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/deliveries/1/999`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-09-25" }),
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("DELETE /api/deliveries removes the delivery and responds 200 with the full updated data", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    // The fixture has the delivery (1, 1): this undoes it.
    const response = await fetch(`${baseUrl}/api/deliveries/1/1`, {
      method: "DELETE",
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(Array.isArray(data.practices));
    assert.ok(Array.isArray(data.students));
    assert.deepEqual(data.deliveries, []);
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.deliveries, data.deliveries);
  });
});

test("DELETE /api/deliveries responds 404 when the studentId does not exist and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/deliveries/999/1`, {
      method: "DELETE",
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("DELETE /api/deliveries responds 404 when the practiceId does not exist and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/deliveries/1/999`, {
      method: "DELETE",
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("DELETE /api/deliveries responds 404 on an already-deleted delivery and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const first = await fetch(`${baseUrl}/api/deliveries/1/1`, {
      method: "DELETE",
    });
    assert.equal(first.status, 200);
    const afterFirst = await fs.readFile(tempData, "utf8");

    const second = await fetch(`${baseUrl}/api/deliveries/1/1`, {
      method: "DELETE",
    });
    assert.equal(second.status, 404);
    assert.deepEqual(await second.json(), { error: "not found" });
    const afterSecond = await fs.readFile(tempData, "utf8");
    assert.equal(afterSecond, afterFirst);
  });
});

test("POST /api/students adds a student with the next id and responds 200 with the full updated data", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const response = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Grace Hopper", group: "DAM-2" }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(Array.isArray(data.practices));
    assert.ok(Array.isArray(data.students));
    assert.equal(data.students.length, 3);
    const added = data.students.find((s) => s.name === "Grace Hopper");
    assert.ok(added);
    assert.equal(added.id, 3);
    assert.equal(added.group, "DAM-2");
    assert.equal(added.observations, "");
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.students, data.students);
  });
});

test("POST /api/students stores the observations when given", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const response = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Grace Hopper",
        group: "DAM-2",
        observations: "Needs extra support",
      }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    const added = data.students.find((s) => s.name === "Grace Hopper");
    assert.ok(added);
    assert.equal(added.observations, "Needs extra support");
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.students, data.students);
  });
});

test("POST /api/students accepts a body without a group", async () => {
  await withFixtureServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Grace Hopper" }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    const added = data.students.find((s) => s.name === "Grace Hopper");
    assert.ok(added);
    assert.equal(added.group, "");
    assert.equal(added.observations, "");
  });
});

test("POST /api/students responds 400 on invalid bodies and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");

    const cases = [
      JSON.stringify({}), // missing name
      JSON.stringify({ name: "" }), // blank name
      JSON.stringify({ name: "   " }), // blank name with spaces
      JSON.stringify({ name: "Ada", group: "a".repeat(41) }), // group too long
      JSON.stringify({ name: "Ada", observations: "a".repeat(201) }), // observations too long
      JSON.stringify({ name: "Ada", observations: 42 }), // observations not a string
      "{ not json", // malformed JSON
    ];
    for (const body of cases) {
      const response = await fetch(`${baseUrl}/api/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      assert.equal(response.status, 400);
      const error = await response.json();
      assert.equal(typeof error.error, "string");
      assert.ok(error.error.length > 0);
    }

    // Nothing changed on disk.
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("PUT /api/students/:id updates the student and responds 200 with the full updated data", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const response = await fetch(`${baseUrl}/api/students/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Ada Lovelace", group: "DAM-2" }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.students.length, 2);
    const updated = data.students.find((s) => s.id === 1);
    assert.ok(updated);
    assert.equal(updated.name, "Ada Lovelace");
    assert.equal(updated.group, "DAM-2");
    assert.equal(updated.observations, "");
    // The other student is untouched.
    const other = data.students.find((s) => s.id === 2);
    assert.deepEqual(other, { id: 2, name: "Alan Turing", group: "DAM-1" });
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.students, data.students);
  });
});

test("PUT /api/students/:id updates the observations", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const response = await fetch(`${baseUrl}/api/students/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Ada Lovelace",
        group: "DAM-1",
        observations: "Excellent course work",
      }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    const updated = data.students.find((s) => s.id === 1);
    assert.ok(updated);
    assert.equal(updated.observations, "Excellent course work");
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.students, data.students);
  });
});

test("PUT /api/students/:id responds 400 on invalid bodies and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");

    const cases = [
      JSON.stringify({}), // missing name
      JSON.stringify({ name: "   " }), // blank name
      JSON.stringify({ name: "Ada", group: "a".repeat(41) }), // group too long
      JSON.stringify({ name: "Ada", observations: "a".repeat(201) }), // observations too long
      JSON.stringify({ name: "Ada", observations: 42 }), // observations not a string
      "{ not json", // malformed JSON
    ];
    for (const body of cases) {
      const response = await fetch(`${baseUrl}/api/students/1`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body,
      });
      assert.equal(response.status, 400);
      const error = await response.json();
      assert.equal(typeof error.error, "string");
      assert.ok(error.error.length > 0);
    }

    // Nothing changed on disk.
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("PUT /api/students/:id responds 404 when the id does not exist and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/students/999`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Grace Hopper", group: "DAM-2" }),
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("DELETE /api/students/:id removes the student and cascades their deliveries", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    // Give student 2 a delivery so the cascade is observable.
    const marked = await fetch(`${baseUrl}/api/deliveries/2/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-09-25" }),
    });
    assert.equal(marked.status, 200);

    const response = await fetch(`${baseUrl}/api/students/1`, {
      method: "DELETE",
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(Array.isArray(data.practices));
    // Student 1 is gone; student 2 remains.
    assert.deepEqual(
      data.students.map((s) => s.id),
      [2]
    );
    // The delivery of student 1 is gone; the one of student 2 remains.
    assert.deepEqual(data.deliveries, [
      { studentId: 2, practiceId: 1, date: "2026-09-25" },
    ]);
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.students, data.students);
    assert.deepEqual(onDisk.deliveries, data.deliveries);
  });
});

test("DELETE /api/students/:id responds 404 when the id does not exist and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/students/999`, {
      method: "DELETE",
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("POST /api/practices adds a practice with the next id and responds 200 with the full updated data", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const response = await fetch(`${baseUrl}/api/practices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Pràctica 3", dueDate: "2026-11-05" }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(Array.isArray(data.practices));
    assert.ok(Array.isArray(data.students));
    assert.ok(Array.isArray(data.deliveries));
    assert.equal(data.practices.length, 3);
    const added = data.practices.find((p) => p.title === "Pràctica 3");
    assert.ok(added);
    assert.equal(added.id, 3);
    assert.equal(added.dueDate, "2026-11-05");
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.practices, data.practices);
  });
});

test("POST /api/practices responds 400 on invalid bodies and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");

    const cases = [
      JSON.stringify({}), // missing title and dueDate
      JSON.stringify({ title: "" }), // blank title
      JSON.stringify({ title: "   " }), // blank title with spaces
      JSON.stringify({ title: "Pràctica 3" }), // missing dueDate
      JSON.stringify({ title: "Pràctica 3", dueDate: "" }), // blank dueDate
      JSON.stringify({ title: "Pràctica 3", dueDate: "05/11/2026" }), // wrong format
      JSON.stringify({ title: "Pràctica 3", dueDate: "2026-11-5" }), // wrong format
      "{ not json", // malformed JSON
    ];
    for (const body of cases) {
      const response = await fetch(`${baseUrl}/api/practices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      assert.equal(response.status, 400);
      const error = await response.json();
      assert.equal(typeof error.error, "string");
      assert.ok(error.error.length > 0);
    }

    // Nothing changed on disk.
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("PUT /api/practices/:id updates the practice and responds 200 with the full updated data", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const response = await fetch(`${baseUrl}/api/practices/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Pràctica 1 bis", dueDate: "2026-09-30" }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.practices.length, 2);
    const updated = data.practices.find((p) => p.id === 1);
    assert.ok(updated);
    assert.equal(updated.title, "Pràctica 1 bis");
    assert.equal(updated.dueDate, "2026-09-30");
    // The other practice is untouched.
    const other = data.practices.find((p) => p.id === 2);
    assert.deepEqual(other, {
      id: 2,
      title: "Pràctica 2",
      dueDate: "2026-10-08",
    });
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.practices, data.practices);
  });
});

test("PUT /api/practices/:id responds 400 on invalid bodies and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");

    const cases = [
      JSON.stringify({}), // missing title and dueDate
      JSON.stringify({ title: "   " }), // blank title
      JSON.stringify({ title: "Pràctica 1" }), // missing dueDate
      JSON.stringify({ title: "Pràctica 1", dueDate: "30/09/2026" }), // wrong format
      "{ not json", // malformed JSON
    ];
    for (const body of cases) {
      const response = await fetch(`${baseUrl}/api/practices/1`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body,
      });
      assert.equal(response.status, 400);
      const error = await response.json();
      assert.equal(typeof error.error, "string");
      assert.ok(error.error.length > 0);
    }

    // Nothing changed on disk.
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("PUT /api/practices/:id responds 404 when the id does not exist and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/practices/999`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Pràctica 3", dueDate: "2026-11-05" }),
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});

test("DELETE /api/practices/:id removes the practice and cascades its deliveries", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    // Give practice 2 a delivery so the cascade is observable.
    const marked = await fetch(`${baseUrl}/api/deliveries/2/2`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-10-07" }),
    });
    assert.equal(marked.status, 200);

    const response = await fetch(`${baseUrl}/api/practices/1`, {
      method: "DELETE",
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(Array.isArray(data.practices));
    // Practice 1 is gone; practice 2 remains.
    assert.deepEqual(
      data.practices.map((p) => p.id),
      [2]
    );
    // The deliveries of practice 1 are gone; the one of practice 2 remains.
    assert.deepEqual(data.deliveries, [
      { studentId: 2, practiceId: 2, date: "2026-10-07" },
    ]);
    // The change is on disk.
    const onDisk = JSON.parse(await fs.readFile(tempData, "utf8"));
    assert.deepEqual(onDisk.practices, data.practices);
    assert.deepEqual(onDisk.deliveries, data.deliveries);
  });
});

test("DELETE /api/practices/:id responds 404 when the id does not exist and changes nothing", async () => {
  await withFixtureServer(async (baseUrl, tempData) => {
    const before = await fs.readFile(tempData, "utf8");
    const response = await fetch(`${baseUrl}/api/practices/999`, {
      method: "DELETE",
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "not found" });
    const after = await fs.readFile(tempData, "utf8");
    assert.equal(after, before);
  });
});