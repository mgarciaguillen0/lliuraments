// Lliuraments server: static files from webs/ plus the JSON API.
// Uses only Node built-in modules. Exports createServer(dataFile),
// which returns the server without listening; it listens only when
// this module is run directly.

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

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