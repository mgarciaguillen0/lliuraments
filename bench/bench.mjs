// Model benchmark: runs the same requests against several models and
// reports speed (tokens per second) and correctness.
//
// Usage: node bench/bench.mjs   (from the repository root)

import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);

const REQUEST_TIMEOUT_MS = 180_000;

const SPEED_PROMPT =
  "Write a story of about 200 words about a lighthouse keeper.";

const CORRECTNESS_QUESTIONS = [
  {
    prompt: "What is 17 times 23? Answer with the number only.",
    check: (text) => text.includes("391"),
  },
  {
    prompt:
      "A class has 28 students. Three quarters of them handed in the assignment, and 5 of those were late. How many handed it in on time? Answer with the number only.",
    check: (text) => text.includes("16"),
  },
  {
    prompt:
      "If March 14 is a Friday, what day of the week is March 31 of the same year? Answer with the day only.",
    check: (text) => text.toLowerCase().includes("monday"),
  },
];

// --- helpers ---------------------------------------------------------------

// Minimal .env parser: KEY=VALUE lines, optional surrounding quotes.
function parseEnv(text) {
  const env = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

async function readEnvFile(filePath) {
  return parseEnv(await readFile(filePath, "utf8"));
}

// Remove <think>...</think> blocks (including unterminated ones).
function stripThinkBlocks(text) {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

// One chat completion request. Returns { text, tokensPerSecond }.
async function chatCompletion(model, baseUrl, apiKey, prompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const startedAt = Date.now();
  try {
    const headers = { "Content-Type": "application/json" };
    if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
    const response = await fetch(baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0,
        max_tokens: 1500,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    const elapsedSeconds = (Date.now() - startedAt) / 1000;
    const completionTokens = data.usage?.completion_tokens ?? 0;
    return {
      text: data.choices?.[0]?.message?.content ?? "",
      tokensPerSecond:
        elapsedSeconds > 0 ? completionTokens / elapsedSeconds : 0,
    };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("timeout");
    }
    if (
      error.cause?.code === "ECONNREFUSED" ||
      error.cause?.code === "ECONNRESET"
    ) {
      throw new Error("server not reachable");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// Short, human-readable error phrase for a failed request.
function errorPhrase(error) {
  const message = String(error?.message ?? error);
  if (message.startsWith("HTTP ")) return message; // e.g. "HTTP 401"
  if (message === "timeout") return "timeout";
  if (message === "server not reachable") return "server not reachable";
  return message.slice(0, 80);
}

// --- benchmark -------------------------------------------------------------

async function runModel(model) {
  const result = {
    model: model.name,
    where: model.where,
    tokensPerSecond: null,
    runs: [],
    correct: 0,
    total: CORRECTNESS_QUESTIONS.length,
    error: "",
  };

  // Speed: three identical requests, one after another.
  const speedRuns = [];
  for (let i = 1; i <= 3; i++) {
    process.stdout.write(`  speed run ${i}/3 ... `);
    try {
      const { tokensPerSecond } = await chatCompletion(
        model.name,
        model.baseUrl,
        model.apiKey,
        SPEED_PROMPT
      );
      speedRuns.push(tokensPerSecond);
      process.stdout.write(`${tokensPerSecond.toFixed(1)} tok/s\n`);
    } catch (error) {
      process.stdout.write(`failed (${errorPhrase(error)})\n`);
      result.error = errorPhrase(error);
      break; // keep the row, move on to the next model
    }
  }
  if (speedRuns.length > 0) {
    result.runs = speedRuns.map((v) => Math.round(v * 10) / 10);
    result.tokensPerSecond = Math.round(median(speedRuns) * 10) / 10;
  }

  // Correctness: one request per question.
  for (let i = 0; i < CORRECTNESS_QUESTIONS.length; i++) {
    const question = CORRECTNESS_QUESTIONS[i];
    process.stdout.write(`  question ${i + 1}/${CORRECTNESS_QUESTIONS.length} ... `);
    try {
      const { text } = await chatCompletion(
        model.name,
        model.baseUrl,
        model.apiKey,
        question.prompt
      );
      const ok = question.check(stripThinkBlocks(text));
      if (ok) result.correct++;
      process.stdout.write(ok ? "correct\n" : "wrong\n");
    } catch (error) {
      process.stdout.write(`failed (${errorPhrase(error)})\n`);
      if (!result.error) result.error = errorPhrase(error);
    }
  }

  return result;
}

function printTable(results) {
  const headers = ["model", "where", "tokens/s", "correct", "error"];
  const rows = results.map((r) => [
    r.model,
    r.where,
    r.tokensPerSecond === null ? "-" : r.tokensPerSecond.toFixed(1),
    `${r.correct}/${r.total}`,
    r.error || "-",
  ]);
  const widths = headers.map((h, col) =>
    Math.max(h.length, ...rows.map((row) => row[col].length))
  );
  const line = (cells) =>
    cells.map((cell, col) => cell.padEnd(widths[col])).join("  ");
  console.log("\n" + line(headers));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  for (const row of rows) console.log(line(row));
}

async function main() {
  // 1. Read the shared settings.
  const settings = await readEnvFile(join(ROOT, "cli", "settings.env"));
  const baseUrl = settings.OPENAI_BASE_URL ?? "";
  const apiKey = settings.OPENAI_API_KEY ?? "";
  if (!apiKey) {
    console.error(
      "Missing key: write your IETI key in cli/settings.env (OPENAI_API_KEY)"
    );
    process.exit(1);
  }

  // 2. Build the model list.
  const models = [
    { name: "active-model", baseUrl, apiKey, where: "course server" },
    { name: "deepseek-flash", baseUrl, apiKey, where: "course server" },
  ];
  const localEnvPath = join(HERE, "local.env");
  if (existsSync(localEnvPath)) {
    const local = await readEnvFile(localEnvPath);
    models.push({
      name: local.LOCAL_MODEL ?? "",
      baseUrl: local.LOCAL_BASE_URL ?? "",
      apiKey: local.LOCAL_API_KEY ?? "",
      where: local.LOCAL_WHERE ?? "",
    });
  }

  // 3. Run each model, one request at a time.
  const results = [];
  for (const model of models) {
    console.log(`\nBenchmarking ${model.name} (${model.where})`);
    results.push(await runModel(model));
  }

  // 4. Show the summary table.
  printTable(results);

  // 5. Save the results (no keys, no URLs).
  const output = {
    date: new Date().toISOString(),
    results: results.map((r) => ({
      model: r.model,
      where: r.where,
      tokensPerSecond: r.tokensPerSecond,
      runs: r.runs,
      correct: r.correct,
      total: r.total,
      error: r.error,
    })),
  };
  await writeFile(join(HERE, "results.json"), JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log(`\nResults saved to bench/results.json`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
