#!/usr/bin/env node
// Keeps poteto-mode on for a whole session. Reads a hook's JSON on stdin and prints context for the model.
//   begin    poteto-mode was invoked: give the session a decision trail and say where it is
//   remind   a message arrived while the mode is on (poteto-mode's own frontmatter runs this one)
//   restore  the session was compacted, resumed, or forked: say how to pick the run back up

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL = "s-tack:poteto-mode";
const MARK = "[s-tack trail]";
const MAX_ROWS = 20;
const MAX_CHARS = 6000;
// The user cannot see hook output, so this line is their only sign that the mode is on.
const STATUS = "Start your first message of a turn, and your final reply, with a line of its own that says where the run is, such as `poteto-mode: Feature, step 5 (verify)`. When no playbook fits, name what you follow instead.";

// Git Bash, PowerShell, and Node all accept forward slashes, so the model can paste these paths into any of them.
const slashes = (path) => path.replaceAll("\\", "/");
const skills = slashes(resolve(dirname(fileURLToPath(import.meta.url)), "../skills"));
const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : "");

const trailFolder = (input) => join(process.env.CLAUDE_PROJECT_DIR ?? input.cwd, ".s-tack");
// Holds the trail's path. Keyed by session, not project, because a session can move to a worktree mid-run.
const runFile = (input) => join(process.env.CLAUDE_PLUGIN_DATA, "runs", input.session_id);

function begin(input) {
  const invoked = input.command_name ?? input.tool_input?.skill;
  // A subagent shares its parent's session, and the trail belongs to the parent.
  if (invoked !== SKILL || input.agent_id) return;
  let trail = read(runFile(input));
  if (!trail) {
    const folder = trailFolder(input);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, ".gitignore"), "*\n");
    trail = slashes(join(folder, `${new Date().toISOString().slice(0, 10)}-${input.session_id.slice(0, 8)}.tsv`));
    mkdirSync(dirname(runFile(input)), { recursive: true });
    writeFileSync(runFile(input), trail);
  }
  return `${MARK} ${trail}
This run's decision trail. Add each row with:
node "${skills}/show-me-your-work/scripts/log.mjs" "${trail}" <phase> <decision> <why> <evidence> <result>
${STATUS}`;
}

function remind() {
  return `poteto-mode is on. Before you act, decide which playbook and step this message belongs to: the current one, or a fresh match for a new task. ${STATUS} Take the playbook's steps in order, and log each one in the trail as you finish or skip it. Easy to miss: architect before code that crosses a function boundary, deslop before a commit, no-comments before a review.`;
}

function restore(input) {
  const trail = read(runFile(input));
  if (!trail) {
    // A fork gets a new session id and cannot see its parent's, so the conversation itself has to say. After a
    // compaction only the summary is left of it, and the summary words the trail its own way.
    if (input.source === "compact" || !existsSync(trailFolder(input))) return;
    return `poteto-mode was on in this conversation if it has a line that starts with "${MARK}", a message that invokes /${SKILL}, or a summary that mentions either one or a trail in .s-tack/. If so, the mode is off until you call the Skill tool with ${SKILL}. Do that before your next step, even for a small question, name the old trail in the new trail's first row, and carry on from the old trail's last rows.`;
  }
  const steps = [
    input.source === "resume" && `Call the Skill tool with ${SKILL}, because its reminder on each message ended when the session closed.`,
    `Read again the playbook the trail names, in ${skills}/poteto-mode/playbooks/, and each skill or principle you are applying, because their text may be gone from your context.`,
    "Find your step in the trail and carry on from it.",
  ].filter(Boolean);
  return `poteto-mode is still on. Before your next step:
${steps.map((step, i) => `${i + 1}. ${step}`).join("\n")}
${MARK} ${trail}
${lastRows(trail)}`;
}

function lastRows(trail) {
  const [header, ...rows] = read(trail).split("\n").filter(Boolean);
  if (!rows.length) return "It has no rows yet.";
  const kept = [];
  let size = 0;
  for (const row of rows.slice(-MAX_ROWS).reverse()) {
    size += row.length;
    if (kept.length && size > MAX_CHARS) break;
    kept.unshift(row.slice(0, MAX_CHARS));
  }
  return `Its last ${kept.length} of ${rows.length} rows:\n${header}\n${kept.join("\n")}`;
}

const input = JSON.parse(readFileSync(0, "utf8"));
const context = { begin, remind, restore }[process.argv[2]](input);
if (context) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: context } }));
}
