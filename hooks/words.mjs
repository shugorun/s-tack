// Checks a quote against what the user said, so that an agent cannot take a memory, a file, or a guess for permission.

import { readFileSync } from "node:fs";

// Claude Code marks who wrote each message. sdk is the prompt of a headless run.
const USER = ["human", "sdk"];
// Text that arrives inside a message without being the user's own.
const FROM_ELSEWHERE = /<(pasted_content|system-reminder)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>/g;

const flat = (text) => text.replace(/\s+/g, " ").trim();

export function userSaid(quote, transcript) {
  const words = flat(quote);
  return readFileSync(transcript, "utf8")
    .split("\n")
    .filter((line) => line.includes('"type":"user"') || line.includes('"queued_command"'))
    .some((line) => spoken(JSON.parse(line)).some((text) => flat(text.replace(FROM_ELSEWHERE, " ")).includes(words)));
}

function spoken(row) {
  // The answers a user clicks or types when the agent asks a question.
  if (row.toolUseResult?.answers) return Object.values(row.toolUseResult.answers).map(String);
  // A message sent while the agent works is a queued command.
  const { origin, content, prompt = content } = row.attachment ?? { origin: row.origin, content: row.message?.content };
  if (!USER.includes(origin?.kind ?? row.turnOrigin) || row.isMeta || row.isCompactSummary) return [];
  return typeof prompt === "string" ? [prompt] : (prompt ?? []).filter(({ type }) => type === "text").map(({ text }) => text);
}
