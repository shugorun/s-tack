import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = join(import.meta.dirname, "mode.mjs");
const log = join(import.meta.dirname, "../skills/show-me-your-work/scripts/log.mjs");
const session = "2aa74077-50ca-4990-9341-e13e82378304";

function project() {
  const root = mkdtempSync(join(tmpdir(), "s-tack mode "));
  const dir = join(root, "project");
  mkdirSync(dir);
  const run = (command, input, projectDir = dir) => {
    const result = spawnSync(process.execPath, [script, command], {
      input: JSON.stringify({ session_id: session, cwd: projectDir, ...input }),
      encoding: "utf8",
      env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir, CLAUDE_PLUGIN_DATA: join(root, "data") },
    });
    assert.equal(result.status, 0, result.stderr);
    if (!result.stdout) return "";
    const output = JSON.parse(result.stdout).hookSpecificOutput;
    assert.equal(output.hookEventName, input.hook_event_name);
    if (input.hook_event_name !== "PreToolUse") return output.additionalContext;
    assert.equal(output.permissionDecision, "deny");
    return output.permissionDecisionReason;
  };
  return { root, dir, run };
}

const typed = { hook_event_name: "UserPromptExpansion", command_name: "s-tack:poteto-mode" };
const called = { hook_event_name: "PostToolUse", tool_name: "Skill", tool_input: { skill: "s-tack:poteto-mode" } };
const start = (source) => ({ hook_event_name: "SessionStart", source });
const trailIn = (context) => /^\[s-tack trail\] (.+)$/m.exec(context)[1];
const addRow = (trail, ...cells) => execFileSync(process.execPath, [log, trail, ...cells]);

test("typing the command and the model calling the skill name the same trail", () => {
  const { run } = project();
  assert.equal(trailIn(run("begin", typed)), trailIn(run("begin", called)));
});

test("the command that begin prints adds a row to the trail", () => {
  const { run } = project();
  const context = run("begin", typed);
  const [, helper, trail] = /^node "([^"]+)" "([^"]+)"/m.exec(context);
  execFileSync(process.execPath, [helper, trail, "Feature", "matched the playbook", "new flag", "SKILL.md", "open"]);
  assert.match(readFileSync(trailIn(context), "utf8"), /\tFeature\tmatched the playbook\t/);
});

test("git does not see the trail", () => {
  const { dir, run } = project();
  execFileSync("git", ["init", "-q", dir]);
  addRow(trailIn(run("begin", typed)), "Feature", "a", "b", "c", "d");
  assert.equal(execFileSync("git", ["-C", dir, "status", "--porcelain"], { encoding: "utf8" }), "");
});

test("another skill, or a subagent that calls this one, starts nothing", () => {
  const { dir, run } = project();
  assert.equal(run("begin", { ...called, tool_input: { skill: "s-tack:deslop" } }), "");
  assert.equal(run("begin", { ...called, agent_id: "a1" }), "");
  assert.ok(!existsSync(join(dir, ".s-tack")));
});

test("compaction hands back the trail and its rows", () => {
  const { run } = project();
  const trail = trailIn(run("begin", typed));
  addRow(trail, "Feature", "architect done", "two shapes", "shapes.md", "picked A");
  const context = run("restore", start("compact"));
  assert.equal(trailIn(context), trail);
  assert.match(context, /architect done/);
  assert.doesNotMatch(context, /Call the Skill tool/);
});

test("a resume also asks for the skill, which turns the reminder back on", () => {
  const { run } = project();
  run("begin", typed);
  assert.match(run("restore", start("resume")), /Call the Skill tool with s-tack:poteto-mode/);
});

test("the trail is still found after the session moves to a worktree", () => {
  const { root, run } = project();
  const trail = trailIn(run("begin", typed));
  const worktree = join(root, "worktree");
  mkdirSync(worktree);
  assert.equal(trailIn(run("restore", start("compact"), worktree)), trail);
});

test("a fork is told to look for the mode in its own conversation, or in the summary of a compacted one", () => {
  const { run } = project();
  run("begin", typed);
  const context = run("restore", { ...start("fork"), session_id: "0c42fb3a-0000" });
  assert.match(context, /was on in this conversation if .*\[s-tack trail\].*summary/);
  assert.match(context, /call the Skill tool with s-tack:poteto-mode/);
});

test("the turn that starts the mode and every later message ask for the line that shows the user where the run is", () => {
  const { run } = project();
  for (const context of [run("begin", typed), run("remind", { hook_event_name: "UserPromptSubmit" })]) {
    assert.match(context, /`poteto-mode: Feature, step 5 \(verify\)`/);
  }
});

test("a session that never used the mode hears nothing", () => {
  const { run } = project();
  for (const source of ["compact", "resume", "fork"]) assert.equal(run("restore", start(source)), "");
});

test("a long trail is cut to its newest rows, under the hook output cap", () => {
  const { run } = project();
  const trail = trailIn(run("begin", typed));
  const rows = Array.from({ length: 50 }, (_, i) => `t\tFeature\trow ${i}\t${"x".repeat(1000)}\te\tr`);
  writeFileSync(trail, `ts\tphase\tdecision\twhy\tevidence\tresult\n${rows.join("\n")}\n`);
  const context = run("restore", start("compact"));
  assert.match(context, /\trow 49\t/);
  assert.doesNotMatch(context, /\trow 20\t/);
  assert.ok(context.length < 10_000);
});

// A run in a clone on branch feat/x, with a remote to push to. at() sets the time that git records for a push or a fetch.
function clone() {
  const { root, dir, run } = project();
  const git = (...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { stdio: "pipe" });
  const at = (year, ...args) =>
    spawnSync("git", ["-C", dir, ...args], { env: { ...process.env, GIT_COMMITTER_DATE: `${year}-01-01T00:00:00Z` } }).status;
  execFileSync("git", ["init", "-q", "--bare", join(root, "remote.git")]);
  execFileSync("git", ["init", "-q", "-b", "feat/x", dir]);
  git("remote", "add", "origin", join(root, "remote.git"));
  git("commit", "-q", "--allow-empty", "-m", "first");
  const trail = trailIn(run("begin", typed));
  const push = (command, input) =>
    run("push", { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...input });
  const logStep = (phase, evidence) => addRow(trail, phase, "done", "asked by the playbook", evidence, "clean");
  return { root, dir, git, at, trail, push, logStep };
}

test("a push is stopped until the trail has a row for each step, and the command it prints adds one", () => {
  const { push, logStep } = clone();
  const reason = push("git push");
  assert.match(reason, /- deslop and no-comments on feat\/x/);
  const [, helper, trail, phase, branch] = /^node "([^"]+)" "([^"]+)" (\S+) "[^"]+" "[^"]+" "([^"]+)"/m.exec(reason);
  execFileSync(process.execPath, [helper, trail, phase, "skipped", "docs only", branch, "n/a"]);
  assert.match(push("git push"), /- no-comments on feat\/x/);
  logStep("no-comments", "branch feat/x");
  assert.equal(push("git push"), "");
});

test("a row covers its branch up to the next push that lands", () => {
  const { root, push, at, git, logStep } = clone();
  logStep("deslop, no-comments", "feat/x");
  git("remote", "set-url", "origin", "nowhere");
  assert.notEqual(at(2099, "push", "-q", "origin", "feat/x"), 0);
  assert.equal(push("git push"), "", "a failed push uses up no row");
  git("remote", "set-url", "origin", "../remote.git");
  assert.equal(at(2020, "push", "-q", "origin", "feat/x"), 0);
  assert.equal(push("git push"), "", "the row is newer than the push");
  const other = join(root, "other");
  git("clone", "-q", "-b", "feat/x", join(root, "remote.git"), other);
  git("-C", other, "commit", "-q", "--allow-empty", "-m", "theirs");
  git("-C", other, "push", "-q");
  assert.equal(at(2099, "pull", "-q", "--ff-only", "origin", "feat/x"), 0);
  assert.equal(push("git push"), "", "someone else's push uses up no row");
  git("commit", "-q", "--allow-empty", "-m", "ours");
  assert.equal(at(2099, "push", "-q", "origin", "feat/x"), 0);
  assert.match(push("git push"), /deslop and no-comments on feat\/x/);
});

test("a row counts only for the branches it names", () => {
  const { push, logStep } = clone();
  logStep("deslop, no-comments", "feat/x, feat/y");
  assert.equal(push("git push origin feat/x feat/y"), "");
  assert.match(push("git push origin feat/x-2"), /on feat\/x-2/);
});

test("a row that only mentions a step does not count", () => {
  const { push, trail } = clone();
  addRow(trail, "start", "Matched Feature, with deslop and no-comments before the push", "new flag", "feat/x", "open");
  assert.match(push("git push"), /deslop and no-comments/);
});

test("the ways an agent writes a push all lead to the branch", () => {
  const { root, dir, push } = clone();
  const bash = dir.replaceAll("\\", "/").replace(/^([A-Z]):/i, (_, drive) => `/${drive.toLowerCase()}`);
  const elsewhere = { cwd: root };
  for (const [command, input] of [
    ["git push -q 2>&1 | tail -1"],
    ["git add -A && git commit -q -m 'a & b' && git push -u origin HEAD 2>/dev/null"],
    ["git commit -q -F - <<'E' && git push origin HEAD\nfix it\n\nwhy\nE\ngit status -sb"],
    ["git push --force-with-lease origin feat/x"],
    ["git push origin main:refs/heads/feat/x"],
    [`git -C "${dir}" --no-pager push`, elsewhere],
    [`cd "${bash}" && git push`, elsewhere],
    ["cd project\ngit fetch -q; git push", elsewhere],
    ["(cd project && git push origin HEAD)", elsewhere],
    [`Set-Location '${dir}'; git push`, { ...elsewhere, tool_name: "PowerShell" }],
    ["git push", { agent_id: "a1" }],
  ]) {
    assert.match(push(command, input), /- deslop and no-comments on feat\/x$/m, command);
  }
});

test("a folder or branch the hook cannot read takes a row for any branch", () => {
  const { push, logStep } = clone();
  for (const command of ['cd "$DIR" && git push', 'for b in a b; do git push origin "$b"; done']) assert.match(push(command), /this branch/);
  logStep("deslop, no-comments", "feat/z");
  for (const command of ['cd "$DIR" && git push', 'for b in a b; do git push origin "$b"; done']) assert.equal(push(command), "");
});

test("a command that sends no commits goes through", () => {
  const { push } = clone();
  for (const command of [
    "git status",
    "git stash push -q -- a.txt",
    "git push origin --delete feat/x",
    "git push origin :feat/x",
    "git push --tags",
    "git push origin refs/tags/v1",
    "git push --dry-run",
    'git commit -q -m "fix git push"',
    "cat > notes.md <<'EOF'\ngit push\nEOF\ngit status",
    "git commit -q -F - @'\ngit push\n'@",
  ]) {
    assert.equal(push(command), "", command);
  }
});

test("a session that never used the mode can push", () => {
  const { push } = clone();
  assert.equal(push("git push", { session_id: "0c42fb3a-0000" }), "");
});
