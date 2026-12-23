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
  practices: [{ id: 1, title: "Pràctica 1", dueDate: "2026-09-24" }],
  students: [{ id: 1, name: "Ada Lovelace", group: "DAM-1" }],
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