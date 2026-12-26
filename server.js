// Lliuraments server: static files from webs/ plus the JSON API.
// Uses only Node built-in modules. Exports createServer(dataFile),
// which returns the server without listening; it listens only when
// this module is run directly.

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  addPractice,
  addStudent,
  removeDelivery,
  removePractice,
  removeStudent,
  updatePractice,
  updateStudent,
  upsertDelivery,
  validateDelivery,
  validatePractice,
  validateStudent,
} from "./webs/lliuraments.js";

const WEB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "webs");
const MAX_BODY_BYTES = 100 * 1024; // 100 kB

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

// Read and JSON.parse the data file on every request.
// When the file is missing, return an empty snapshot.
async function readData(dataFile) {
  try {
    const text = await fs.readFile(dataFile, "utf8");
    const data = JSON.parse(text);
    return {
      practices: Array.isArray(data.practices) ? data.practices : [],
      students: Array.isArray(data.students) ? data.students : [],
      deliveries: Array.isArray(data.deliveries) ? data.deliveries : [],
    };
  } catch (error) {
    if (error.code === "ENOENT") {
      return { practices: [], students: [], deliveries: [] };
    }
    throw error;
  }
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

// Read the request body as text, rejecting bodies larger than 100 kB.
// The body is always drained so the connection stays healthy.
// Returns null when the body is too large or could not be read.
async function readBody(req) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        continue;
      }
      chunks.push(chunk);
    }
  } catch {
    return null;
  }
  if (tooLarge) return null;
  return Buffer.concat(chunks).toString("utf8");
}

// Serve a file from webs/. Returns false when the path escapes webs/
// or the file does not exist.
async function serveStatic(res, pathname) {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    sendError(res, 404, "not found");
    return;
  }
  if (relative.includes("..")) {
    sendError(res, 404, "not found");
    return;
  }
  const filePath = path.join(WEB_DIR, relative);
  const resolved = path.resolve(filePath);
  if (resolved !== WEB_DIR && !resolved.startsWith(WEB_DIR + path.sep)) {
    sendError(res, 404, "not found");
    return;
  }
  let target = resolved;
  try {
    const stats = await fs.stat(target);
    if (stats.isDirectory()) {
      target = path.join(target, "index.html");
    }
  } catch {
    sendError(res, 404, "not found");
    return;
  }
  let content;
  try {
    content = await fs.readFile(target);
  } catch {
    sendError(res, 404, "not found");
    return;
  }
  const type =
    CONTENT_TYPES[path.extname(target).toLowerCase()] ??
    "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": content.length,
    "Cache-Control": "no-store",
  });
  res.end(content);
}

export function createServer(dataFile) {
  // Writes are serialised through a one-slot promise chain, so two
  // requests landing in the same tick cannot interleave a read-modify-write.
  let writeQueue = Promise.resolve();

  function enqueueWrite(task) {
    const result = writeQueue.then(task, task);
    writeQueue = result.catch(() => {});
    return result;
  }

  // Write the whole file back on every change: first to a temporary
  // file, then renamed, so no copy is kept in memory.
  async function writeData(data) {
    const tempFile = `${dataFile}.tmp`;
    await fs.writeFile(tempFile, JSON.stringify(data, null, 2) + "\n", "utf8");
    await fs.rename(tempFile, dataFile);
  }

  return http.createServer(async (req, res) => {
    let pathname;
    try {
      pathname = new URL(req.url, "http://localhost").pathname;
    } catch {
      sendError(res, 400, "bad request");
      return;
    }

    // Never accept bodies larger than 100 kB.
    const declaredLength = Number(req.headers["content-length"] ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      sendError(res, 400, "body too large");
      res.on("close", () => req.destroy());
      return;
    }

    if (pathname === "/api/data") {
      if (req.method !== "GET") {
        sendError(res, 404, "not found");
        return;
      }
      try {
        const data = await readData(dataFile);
        sendJson(res, 200, data);
      } catch {
        sendError(res, 500, "could not read data");
      }
      return;
    }

    // POST /api/students — add a student. Body: { "name": "…", "group": "…",
    // "observations": "…" }.
    // PUT /api/students/:id — update a student. Body: { "name": "…",
    // "group": "…", "observations": "…" }.
    // DELETE /api/students/:id — remove the student and every delivery
    // whose studentId is that id.
    if (
      pathname === "/api/students" ||
      /^\/api\/students\/\d+$/.test(pathname)
    ) {
      const isCollection = pathname === "/api/students";
      const id = isCollection
        ? null
        : Number(pathname.slice("/api/students/".length));

      if (isCollection && req.method !== "POST") {
        sendError(res, 404, "not found");
        return;
      }
      if (!isCollection && req.method !== "PUT" && req.method !== "DELETE") {
        sendError(res, 404, "not found");
        return;
      }

      // DELETE: remove the student and cascade-delete their deliveries.
      // A studentId that does not resolve responds 404 and nothing
      // changes on disk.
      if (!isCollection && req.method === "DELETE") {
        try {
          const data = await readData(dataFile);
          const exists = data.students.some((student) => student.id === id);
          if (!exists) {
            sendError(res, 404, "not found");
            return;
          }
          const updated = removeStudent(data, id);
          await enqueueWrite(() => writeData(updated));
          sendJson(res, 200, updated);
        } catch {
          sendError(res, 500, "could not save data");
        }
        return;
      }

      const rawBody = await readBody(req);
      if (rawBody === null) {
        sendError(res, 400, "body too large");
        return;
      }
      let body;
      try {
        body = JSON.parse(rawBody);
      } catch {
        sendError(res, 400, "invalid JSON body");
        return;
      }
      const validation = validateStudent(body);
      if (!validation.ok) {
        sendError(res, 400, validation.error);
        return;
      }

      try {
        const data = await readData(dataFile);
        if (!isCollection) {
          const exists = data.students.some((student) => student.id === id);
          if (!exists) {
            sendError(res, 404, "not found");
            return;
          }
        }
        const updated = isCollection
          ? addStudent(data, validation.name, validation.group, validation.observations)
          : updateStudent(
              data,
              id,
              validation.name,
              validation.group,
              validation.observations
            );
        await enqueueWrite(() => writeData(updated));
        sendJson(res, 200, updated);
      } catch {
        sendError(res, 500, "could not save data");
      }
      return;
    }

    // POST /api/practices — add a practice. Body: { "title": "…",
    // "dueDate": "YYYY-MM-DD" }.
    // PUT /api/practices/:id — update a practice. Body: { "title": "…",
    // "dueDate": "YYYY-MM-DD" }.
    // DELETE /api/practices/:id — remove the practice and every delivery
    // whose practiceId is that id.
    if (
      pathname === "/api/practices" ||
      /^\/api\/practices\/\d+$/.test(pathname)
    ) {
      const isCollection = pathname === "/api/practices";
      const id = isCollection
        ? null
        : Number(pathname.slice("/api/practices/".length));

      if (isCollection && req.method !== "POST") {
        sendError(res, 404, "not found");
        return;
      }
      if (!isCollection && req.method !== "PUT" && req.method !== "DELETE") {
        sendError(res, 404, "not found");
        return;
      }

      // DELETE: remove the practice and cascade-delete its deliveries.
      // A practiceId that does not resolve responds 404 and nothing
      // changes on disk.
      if (!isCollection && req.method === "DELETE") {
        try {
          const data = await readData(dataFile);
          const exists = data.practices.some((practice) => practice.id === id);
          if (!exists) {
            sendError(res, 404, "not found");
            return;
          }
          const updated = removePractice(data, id);
          await enqueueWrite(() => writeData(updated));
          sendJson(res, 200, updated);
        } catch {
          sendError(res, 500, "could not save data");
        }
        return;
      }

      const rawBody = await readBody(req);
      if (rawBody === null) {
        sendError(res, 400, "body too large");
        return;
      }
      let body;
      try {
        body = JSON.parse(rawBody);
      } catch {
        sendError(res, 400, "invalid JSON body");
        return;
      }
      const validation = validatePractice(body);
      if (!validation.ok) {
        sendError(res, 400, validation.error);
        return;
      }

      try {
        const data = await readData(dataFile);
        if (!isCollection) {
          const exists = data.practices.some((practice) => practice.id === id);
          if (!exists) {
            sendError(res, 404, "not found");
            return;
          }
        }
        const updated = isCollection
          ? addPractice(data, validation.title, validation.dueDate)
          : updatePractice(data, id, validation.title, validation.dueDate);
        await enqueueWrite(() => writeData(updated));
        sendJson(res, 200, updated);
      } catch {
        sendError(res, 500, "could not save data");
      }
      return;
    }

    // PUT /api/deliveries/:studentId/:practiceId — mark a delivery and
    // correct its date. Body: { "date": "YYYY-MM-DD" }.
    // DELETE /api/deliveries/:studentId/:practiceId — undo a delivery.
    if (pathname.startsWith("/api/deliveries/")) {
      if (req.method !== "PUT" && req.method !== "DELETE") {
        sendError(res, 404, "not found");
        return;
      }
      const segments = pathname.slice("/api/deliveries/".length).split("/");
      if (
        segments.length !== 2 ||
        !/^\d+$/.test(segments[0]) ||
        !/^\d+$/.test(segments[1])
      ) {
        sendError(res, 404, "not found");
        return;
      }
      const studentId = Number(segments[0]);
      const practiceId = Number(segments[1]);

      // DELETE: remove the delivery for the pair. A studentId or
      // practiceId that does not resolve, or a delivery that does not
      // exist, responds 404 and nothing changes on disk.
      if (req.method === "DELETE") {
        try {
          const data = await readData(dataFile);
          const student = data.students.find((s) => s.id === studentId);
          const practice = data.practices.find((p) => p.id === practiceId);
          const exists = data.deliveries.some(
            (delivery) =>
              delivery.studentId === studentId &&
              delivery.practiceId === practiceId
          );
          if (!student || !practice || !exists) {
            sendError(res, 404, "not found");
            return;
          }
          const updated = removeDelivery(data, studentId, practiceId);
          await enqueueWrite(() => writeData(updated));
          sendJson(res, 200, updated);
        } catch {
          sendError(res, 500, "could not save data");
        }
        return;
      }

      const rawBody = await readBody(req);
      if (rawBody === null) {
        sendError(res, 400, "body too large");
        return;
      }
      let body;
      try {
        body = JSON.parse(rawBody);
      } catch {
        sendError(res, 400, "invalid JSON body");
        return;
      }
      const validation = validateDelivery(body);
      if (!validation.ok) {
        sendError(res, 400, validation.error);
        return;
      }

      try {
        const data = await readData(dataFile);
        const student = data.students.find((s) => s.id === studentId);
        const practice = data.practices.find((p) => p.id === practiceId);
        if (!student || !practice) {
          sendError(res, 404, "not found");
          return;
        }
        const updated = upsertDelivery(
          data,
          studentId,
          practiceId,
          validation.date
        );
        await enqueueWrite(() => writeData(updated));
        sendJson(res, 200, updated);
      } catch {
        sendError(res, 500, "could not save data");
      }
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendError(res, 404, "not found");
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      sendError(res, 404, "not found");
      return;
    }

    try {
      await serveStatic(res, pathname);
    } catch {
      sendError(res, 500, "internal error");
    }
  });
}

// Listen only when this module is run directly (not when imported by tests).
const isMain =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const dataFile = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "data",
    "lliuraments.json"
  );
  const server = createServer(dataFile);
  server.listen(port, () => {
    console.log(`Lliuraments server running at http://localhost:${port}`);
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", `http://localhost:${port}`], {
        stdio: "ignore",
      });
    }
  });
}