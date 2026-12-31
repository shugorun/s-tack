// What the hook tests share: a project folder, a clone in it, and a way to run mode.mjs on a hook's input.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dirname, "mode.mjs");
const recorder = join(import.meta.dirname, "record.mjs");
const log = join(import.meta.dirname, "../skills/show-me-your-work/scripts/log.mjs");
const session = "2aa74077-50ca-4990-9341-e13e82378304";

export function project() {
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

export const typed = { hook_event_name: "UserPromptExpansion", command_name: "s-tack:poteto-mode" };
export const trailIn = (context) => /^\[s-tack trail\] (.+)$/m.exec(context)[1];
export const addRow = (trail, ...cells) => execFileSync(process.execPath, [log, trail, ...cells]);

// A run in a clone on branch feat/x, whose first commit is pushed. write() leaves a file uncommitted.
export function clone() {
  const { root, dir, run } = project();
  const git = (...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8", stdio: "pipe" });
  const write = (path, text) => writeFileSync(join(dir, path), text);
  const commit = (path, text) => {
    write(path, text);
    git("add", path);
    git("commit", "-q", "-m", `change ${path}`);
  };
  execFileSync("git", ["init", "-q", "--bare", join(root, "remote.git")]);
  execFileSync("git", ["init", "-q", "-b", "feat/x", dir]);
  git("remote", "add", "origin", join(root, "remote.git"));
  commit("old.mjs", "export const old = 1; // as before\n");
  git("push", "-q", "-u", "origin", "feat/x");
  const trail = trailIn(run("begin", typed));
  const push = (command = "git push", input) =>
    run("push", { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...input });
  const record = (steps, ...rest) => execFileSync(process.execPath, [recorder, trail, steps, dir, "clean", ...rest], { encoding: "utf8" });
  return { root, dir, git, write, commit, trail, push, record };
}
