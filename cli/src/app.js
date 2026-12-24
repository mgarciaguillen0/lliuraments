import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOLS } from "./tools.js";
import { callModel } from "./llm.js";

// Reads cli/settings.env and stores each VARIABLE=value pair in process.env.
// Empty lines and lines starting with # are ignored; quotes around values are removed.
function loadEnvSettings() {
  const settingsPath = join(dirname(fileURLToPath(import.meta.url)), "..", "settings.env");
  const content = readFileSync(settingsPath, "utf8");

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = stripQuotes(trimmed.slice(separatorIndex + 1).trim());
    process.env[key] = value;
  }
}

function stripQuotes(value) {
  const first = value[0];
  const last = value[value.length - 1];
  if (value.length >= 2 && ((first === '"' && last === '"') || (first === "'" && last === "'"))) {
    return value.slice(1, -1);
  }
  return value;
}

loadEnvSettings();
console.log("Lliuraments CLI");

// System message sent to the model.
const SYSTEM_MESSAGE = {
  role: "system",
  content:
    "You are an assistant for a teacher using a command-line tool about assignment deliveries. The user may write in Catalan, Spanish, or English. Always answer in the same language as the user. You cannot access the data directly. You can only request the available functions. Use function calling when you need information about students, their deliveries or their pending assignments. Never invent data.",
};

// The user question comes from the command line.
const userQuestion = process.argv.slice(2).join(" ");
if (userQuestion.trim() === "") {
  console.log('Usage: npm start -- "question"');
  process.exit(1);
}

console.log("USER MESSAGE");
console.log(userQuestion);

const messages = [
  SYSTEM_MESSAGE,
  { role: "user", content: userQuestion },
];

// Function-calling loop: call the model, run any tool calls, send the
// results back, until the model answers with text or the limit is reached.
const MAX_MODEL_CALLS = 5;
let finished = false;

for (let call = 1; call <= MAX_MODEL_CALLS; call++) {
  const message = await callModel(messages);

  if (!message.tool_calls) {
    if (!message.content) {
      console.log(
        "EMPTY MODEL RESPONSE: no text and no tool calls. If FINISH REASON is length, raise MAX_TOKENS."
      );
      process.exit(1);
    }
    console.log("FINAL MODEL RESPONSE");
    console.log(message.content);
    finished = true;
    break;
  }

  // Append the assistant message exactly once, as it arrived.
  messages.push(message);

  for (const toolCall of message.tool_calls) {
    const name = toolCall.function.name;
    const rawArguments = toolCall.function.arguments;

    console.log("TOOL CALL DETECTED");
    console.log(name);
    console.log(rawArguments);

    let args;
    try {
      args = JSON.parse(rawArguments);
    } catch {
      args = { error: "invalid JSON arguments" };
    }

    let result;
    if (!(name in TOOLS)) {
      result = { error: "unknown function" };
    } else {
      result = TOOLS[name](args);
    }

    console.log("FUNCTION EXECUTED");
    console.log(JSON.stringify(result, null, 2));

    messages.push({
      role: "tool",
      tool_call_id: toolCall.id,
      content: JSON.stringify(result),
    });

    console.log("TOOL RESULT SENT BACK TO MODEL");
  }
}

if (!finished) {
  console.log(`ERROR: reached the maximum number of model calls (${MAX_MODEL_CALLS})`);
  process.exit(1);
}