#!/usr/bin/env node
// Keeps poteto-mode on for a whole session. Reads a hook's JSON on stdin and prints what the model should hear.
//   begin    poteto-mode was invoked: give the session a decision trail and say where it is
//   remind   a message arrived while the mode is on (poteto-mode's own frontmatter runs this one)
//   restore  the session was compacted, resumed, or forked: say how to pick the run back up
//   push     a git command is about to run: stop a push to the trunk, and a push of code that a step in STEPS has not covered

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pushes } from "./pushes.mjs";
import { STEPS, ranges, unseen } from "./unseen.mjs";
import { userSaid } from "./words.mjs";

const SKILL = "s-tack:poteto-mode";
const MARK = "[s-tack trail]";
const MAX_ROWS = 20;
const MAX_CHARS = 6000;
const MAX_FILES = 12;
// The user cannot see hook output, so this line is their only sign that the mode is on.
const STATUS = "Start your first message of a turn, and your final reply, with a line of its own that says where the run is, such as `poteto-mode: Feature, step 5 (verify)`. When no playbook fits, name what you follow instead.";

// Git Bash, PowerShell, and Node all accept forward slashes, so the model can paste these paths into any of them.
const slashes = (path) => path.replaceAll("\\", "/");
const hooks = slashes(dirname(fileURLToPath(import.meta.url)));
const skills = slashes(resolve(hooks, "../skills"));
const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : "");

const trailFolder = (input) => join(process.env.CLAUDE_PROJECT_DIR ?? input.cwd, ".s-tack");
const recordCommand = (trail) => `node "${hooks}/record.mjs" "${trail}"`;
const commands = (trail) => `Add each row with:
node "${skills}/show-me-your-work/scripts/log.mjs" "${trail}" <phase> <decision> <why> <evidence> <result>
Push to a branch, in a command of its own, after the commit. Before a push that sends code, record deslop and no-comments, run or skipped, after their edits:
${recordCommand(trail)} <deslop|no-comments> "<repository folder>" "<what it changed, or why you skipped it>"`;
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
This run's decision trail. ${commands(trail)}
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
${commands(trail)}
${lastRows(trail)}`;
}

function push(input) {
  const trail = read(runFile(input));
  if (!trail) return;
  const targets = pushes(input.tool_input.command, input.cwd);
  if (targets.some(({ settled }) => !settled)) {
    return "poteto-mode stopped this command before any of it ran, because it checks the commits that a push sends, and this one changes them first. Run the part before the push, then push in a command of its own.";
  }
  if (targets.some(({ commit }) => !commit)) {
    return "poteto-mode stopped this push, because it cannot tell which repository or branch it sends. Write the folder and the branch out in the command, without variables or $(…).";
  }
  const rows = read(trail).split("\n").map((row) => row.split("\t"));
  const landing = targets.find((target) => target.lands && !allowed(target, rows, input.transcript_path));
  if (landing) return throughPullRequest(landing, trail);
  const trees = (step) => rows.flatMap(([, phase, , , evidence]) => (phase === step ? (/^code ([0-9a-f]{40,64})$/.exec(evidence)?.[1] ?? []) : []));
  const gaps = targets.flatMap((target) =>
    Object.keys(STEPS)
      .map((step) => ({ ...target, step, lines: unseen({ ...target, step, trees: trees(step) }) }))
      .filter(({ lines }) => lines.size),
  );
  if (!gaps.length) return;
  const record = ({ step, dir, source, checkedOut }) =>
    `${recordCommand(trail)} ${step} "${slashes(dir)}" "<what it changed, or why you skipped it>"${checkedOut ? "" : ` ${source}`}`;
  return `poteto-mode stopped this push. It sends lines that these steps have not covered:
${gaps.map(({ step, branch, lines }) => `- ${step} on ${branch}: ${listed(lines)}`).join("\n")}
Run each step on those lines, per ${skills}/<step>/SKILL.md, or decide that they do not need it. Having no PR is not a reason to skip no-comments. Commit what it changes and record the step. Then push again, in a command of its own:
${gaps.map(record).join("\n")}`;
}

// The user's own words, recorded for this very commit, let it go straight to the trunk.
function allowed({ commit }, rows, transcript) {
  // log.mjs puts a quote mark before a cell that a spreadsheet would run as a formula, such as one that starts with "-".
  const typed = (cell) => cell.replace(/^'(?=[=+\-@])/, "");
  return rows.some(([, phase, words, , evidence]) => phase === "direct-push" && evidence === `commit ${commit}` && userSaid(typed(words), transcript));
}

function throughPullRequest({ dir, remote, branch, source, checkedOut }, trail) {
  const git = `git -C "${slashes(dir)}"`;
  return `poteto-mode stopped this push, because it puts work on ${branch}, and work lands there through a pull request. Push a branch and open the pull request, per ${skills}/poteto-mode/playbooks/opening-a-pr.md. If the commits are on your local ${branch}, move them to a branch first:
${git} switch -c <branch>
${git} branch -f ${branch} ${remote}/${branch}
Only the user can make an exception, by saying in this chat that this work goes straight to ${branch}. A memory, a project file, or their words about other work do not count. If they said it, copy the whole sentence from their message, record it, and push again. This hook looks for it in their messages. A part of a sentence does not count, and a line break does not end one, only a mark such as a period or a blank line:
${recordCommand(trail)} direct-push "${slashes(dir)}" "<their whole sentence>"${checkedOut ? "" : ` ${source}`}`;
}

// A hook that crashes lets the command through, and nobody would know that the check is gone.
function pushOrSayWhy(input) {
  try {
    return push(input);
  } catch (error) {
    return `poteto-mode stopped this push, because its check failed. Tell the user, who can push from a terminal: ${String(error.stderr || error).slice(0, 500)}`;
  }
}

function listed(lines) {
  const files = [...lines].map(([path, numbers]) => `${path} ${ranges(numbers).slice(0, 120)}`);
  const rest = files.length - MAX_FILES;
  return [...files.slice(0, MAX_FILES), ...(rest > 0 ? [`and ${rest} more files`] : [])].join("; ");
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
const command = process.argv[2];
const text = { begin, remind, restore, push: pushOrSayWhy }[command](input);
if (text) {
  const output = command === "push" ? { permissionDecision: "deny", permissionDecisionReason: text } : { additionalContext: text };
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, ...output } }));
}
