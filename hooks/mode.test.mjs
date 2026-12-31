import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { addRow, project, trailIn, typed } from "./fixture.mjs";

const called = { hook_event_name: "PostToolUse", tool_name: "Skill", tool_input: { skill: "s-tack:poteto-mode" } };
const start = (source) => ({ hook_event_name: "SessionStart", source });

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
  assert.match(context, /^node "[^"]+record\.mjs" /m);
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
