// What the hook tests share: a project folder, and a way to run mode.mjs on a hook's input.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dirname, "mode.mjs");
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
