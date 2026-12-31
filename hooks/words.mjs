// Checks a quote against what the user said, so that an agent cannot take a memory, a file, or a guess for permission.

import { readFileSync } from "node:fs";

// Claude Code marks who wrote each message. sdk is the prompt of a headless run.
const USER = ["human", "sdk"];
// Text that arrives inside a message without being the user's own.
const FROM_ELSEWHERE = /<(pasted_content|system-reminder)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>/g;
// Claude Code wraps a slash command and its text in these.
const COMMAND_TAG = /<\/?command-[\w-]+>/g;

// Where a sentence can start and end. A line break alone is neither, because "do not" can stand on the line before.
const PERIOD = String.raw`(?<!\b(?:e\.g|i\.e|vs))\.`;
const START = String.raw`(?<=^\s*|[。．！？!?]\s*|${PERIOD}\s+|\n\s*\n\s*)`;
const END = String.raw`(?:(?<=[？?])|(?=[。．！!]|${PERIOD}\s|\.?\s*$|\s*\n\s*\n))`;

// The quote has to be whole sentences of one message, so that "push to main" cannot come from "do not push to main".
// The trail keeps a quote on one line, so any white space in it can be a line break in the message.
export function userSaid(quote, transcript) {
  // A quote may leave out the mark at its end, but not a question mark, which changes what the user said.
  const words = quote.trim().replace(/[。．.！!]$/, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const whole = new RegExp(START + words.map(RegExp.escape).join("\\s+") + END);
  const holds = (text) => whole.test(text.replace(FROM_ELSEWHERE, " ").replace(COMMAND_TAG, "\n\n"));
  return readFileSync(transcript, "utf8")
    .split("\n")
    .filter((line) => line.includes('"type":"user"') || line.includes('"queued_command"'))
    .some((line) => spoken(JSON.parse(line)).some(holds));
}

function spoken(row) {
  // The answers a user clicks or types when the agent asks a question.
  if (row.toolUseResult?.answers) return Object.values(row.toolUseResult.answers).map(String);
  // A message sent while the agent works is a queued command.
  const { origin, content, prompt = content } = row.attachment ?? { origin: row.origin, content: row.message?.content };
  if (!USER.includes(origin?.kind ?? row.turnOrigin) || row.isMeta || row.isCompactSummary) return [];
  return typeof prompt === "string" ? [prompt] : (prompt ?? []).filter(({ type }) => type === "text").map(({ text }) => text);
}
