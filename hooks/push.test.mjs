import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { addRow, project, trailIn, typed } from "./fixture.mjs";
import { pushes } from "./pushes.mjs";

const recorder = join(import.meta.dirname, "record.mjs");

// A run in a clone on branch feat/x, whose first commit is pushed. write() leaves a file uncommitted.
function clone() {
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

const BOTH = "deslop,no-comments";
const CODE = "export const a = 1;\n// adds one\nexport const inc = (n) => n + 1;\n";

test("a push of code is stopped until each step is recorded, and the commands it prints record them", () => {
  const { push, commit, trail } = clone();
  commit("a.mjs", CODE);
  const reason = push();
  assert.match(reason, /- deslop on feat\/x: a\.mjs 1, 3$/m);
  assert.match(reason, /- no-comments on feat\/x: a\.mjs 2$/m);
  const commands = [...reason.matchAll(/^node "([^"]+)" "([^"]+)" (\S+) "([^"]+)" "[^"]+"$/gm)];
  assert.equal(commands.length, 2);
  const [first, second] = commands.map(([, helper, log, step, folder]) => () => execFileSync(process.execPath, [helper, log, step, folder, "skipped: a test"]));
  first();
  assert.doesNotMatch(push(), /- deslop/);
  assert.match(push(), /- no-comments/);
  second();
  assert.equal(push(), "");
  assert.match(readFileSync(trail, "utf8"), /\tno-comments\tskipped: a test\tbefore pushing a\.mjs\tcode [0-9a-f]{40}\t/);
});

test("a push of prose or data, or of code that is already on the remote, needs no record", () => {
  const { push, commit, git } = clone();
  assert.equal(push(), "");
  commit("notes.md", "# Notes\n");
  commit("package-lock.json", "{}\n");
  assert.equal(push(), "");
  git("push", "-q", "origin", "HEAD:other");
  git("switch", "-q", "-c", "feat/y");
  assert.equal(push("git push -u origin feat/y"), "");
});

test("code without comments asks for deslop alone, and a comment alone for no-comments", () => {
  const { push, commit, record } = clone();
  commit("a.mjs", 'export const url = "https://example.com";\n');
  assert.doesNotMatch(push(), /- no-comments/);
  record("deslop");
  commit("a.mjs", '// 日本語だけのコメント\nexport const url = "https://example.com";\n');
  assert.match(push(), /- no-comments on feat\/x: a\.mjs 1$/m);
  assert.doesNotMatch(push(), /- deslop/);
});

test("an edit after the record asks again, for the edited lines only", () => {
  const { push, commit, record } = clone();
  commit("a.mjs", CODE);
  record(BOTH);
  commit("a.mjs", `${CODE}export const dec = (n) => n - 1;\n`);
  assert.match(push(), /- deslop on feat\/x: a\.mjs 4$/m);
  assert.doesNotMatch(push(), /- no-comments/);
});

test("a deleted comment, new indentation, or a rebase does not ask again", () => {
  const { push, commit, record, git } = clone();
  commit("a.mjs", "export const a = 1; // one\n// next\nexport const b = 2;\n");
  record(BOTH);
  commit("a.mjs", "  export const a = 1;\n  export const b = 2;\n");
  assert.equal(push(), "");
  git("commit", "-q", "--amend", "-m", "again", "--date=2020-01-01T00:00:00Z");
  assert.equal(push("git push --force-with-lease"), "");
});

test("lines that a merge brings in from the remote are not this push's", () => {
  const { root, push, commit, git } = clone();
  const other = join(root, "other");
  git("clone", "-q", "-b", "feat/x", join(root, "remote.git"), other);
  writeFileSync(join(other, "theirs.mjs"), CODE);
  git("-C", other, "add", ".");
  git("-C", other, "commit", "-q", "-m", "theirs");
  git("-C", other, "push", "-q", "origin", "HEAD:main");
  commit("notes.md", "mine\n");
  git("fetch", "-q");
  git("merge", "-q", "--no-edit", "origin/main");
  assert.equal(push(), "");
});

test("a command that changes the branch and then pushes is sent back to be split", () => {
  const { push } = clone();
  for (const command of [
    "git add -A && git commit -q -F - <<'E' && git push origin HEAD\nadd a\nE",
    "git add -A && git commit -q -m 'a & b' && git push -u origin HEAD 2>/dev/null",
    "git pull --rebase && git push",
    "git switch -c feat/z && git push -u origin feat/z",
  ]) {
    assert.match(push(command), /push in a command of its own/, command);
  }
  assert.equal(push("git fetch -q && git push"), "");
});

test("a push is judged by its commits, not by other files in the folder", () => {
  const { push, write, git } = clone();
  write("scratch.mjs", CODE);
  write("old.mjs", CODE);
  assert.equal(push(), "");
  assert.equal(git("status", "--porcelain"), " M old.mjs\n?? scratch.mjs\n");
});

test("a record made before the commit covers it and leaves the index alone", () => {
  const { push, write, git, record } = clone();
  write("a.mjs", CODE);
  record(BOTH);
  assert.equal(git("status", "--porcelain"), "?? a.mjs\n");
  git("add", "a.mjs");
  git("commit", "-q", "-m", "add a");
  assert.equal(push(), "");
});

test("the first push of a new repository is judged as a whole, and can be recorded before its first commit", () => {
  const { dir, push, record, git } = clone();
  rmSync(join(dir, ".git"), { recursive: true, force: true });
  execFileSync("git", ["init", "-q", "-b", "main", dir]);
  assert.match(record("deslop"), /Recorded deslop for old\.mjs/);
  git("add", "-A");
  git("commit", "-q", "-m", "first");
  assert.match(push("git push -u origin main"), /- no-comments on main: old\.mjs 1$/m);
  assert.doesNotMatch(push("git push -u origin main"), /- deslop/);
});

test("only the comment marks of the file's own language count", () => {
  const { push, commit } = clone();
  commit("a.c", "#include <stdio.h>\n");
  commit("a.css", "a { color: #fff; }\n");
  commit("a.py", "half = n // 2\n");
  assert.doesNotMatch(push(), /- no-comments/);
  commit("b.py", "x = 1  # one\n");
  commit("ci.yml", "#日本語\non: push\n");
  assert.match(push(), /- no-comments on feat\/x: b\.py 1; ci\.yml 1$/m);
});

test("a branch that is not checked out is recorded by its commit", () => {
  const { push, commit, git, record } = clone();
  git("switch", "-q", "-c", "feat/y");
  commit("a.mjs", CODE);
  git("switch", "-q", "feat/x");
  assert.equal(push(), "");
  assert.match(push("git push origin feat/y"), /^node .* deslop .* feat\/y$/m);
  assert.match(push("git push --all origin"), /- deslop on feat\/y: a\.mjs/);
  record(BOTH, "feat/y");
  assert.equal(push("git push origin feat/y"), "");
  assert.equal(push("git push --all origin"), "");
});

test("a row that does not name the code it covers does not count", () => {
  const { push, commit, trail } = clone();
  commit("a.mjs", CODE);
  addRow(trail, BOTH, "done", "asked by the playbook", "feat/x", "clean");
  assert.match(push(), /- deslop on feat\/x/);
});

test("the ways an agent writes a push all lead to the code", () => {
  const { root, dir, push, commit } = clone();
  commit("a.mjs", CODE);
  const bash = dir.replaceAll("\\", "/").replace(/^([A-Z]):/i, (_, drive) => `/${drive.toLowerCase()}`);
  const elsewhere = { cwd: root };
  for (const [command, input] of [
    ["git push -q 2>&1 | tail -1"],
    ["git push -u origin HEAD 2>/dev/null"],
    ["GIT_TRACE=0 git push"],
    ["env GIT_SSH_COMMAND='ssh -v' git push"],
    ['git -c http.extraHeader="X: y" push'],
    ["git push --force-with-lease origin feat/x"],
    ["git push -o ci.skip origin feat/x"],
    ["timeout 20 git push"],
    ["timeout --signal=KILL 20s git push"],
    ["command git push"],
    ["time git push"],
    ["if ! git push; then echo failed; fi"],
    ["git \\\n  push origin feat/x"],
    ["git `\n  push origin feat/x", { tool_name: "PowerShell" }],
    ["git.exe push", { tool_name: "PowerShell" }],
    ["git push origin HEAD:refs/heads/feat/x"],
    [`git -C "${dir}" --no-pager push`, elsewhere],
    [`cd "${bash}" && git push`, elsewhere],
    ["cd project\ngit fetch -q; git push", elsewhere],
    [`W="${dir}"; git -C "$W" push`, elsewhere],
    [`$w = '${dir}'; Set-Location $w; git push`, { ...elsewhere, tool_name: "PowerShell" }],
    ["(cd project && git push origin HEAD)", elsewhere],
    [`Set-Location '${dir}'; git push`, { ...elsewhere, tool_name: "PowerShell" }],
    ["git push", { agent_id: "a1" }],
  ]) {
    assert.match(push(command, input), /- deslop on feat\/x: a\.mjs 1, 3$/m, command);
  }
});

test("a folder under ~ is the one in the home folder", () => {
  assert.equal(pushes("cd ~/no-such-project && git push", import.meta.dirname)[0].dir, join(homedir(), "no-such-project"));
});

test("a folder or branch in a variable is sent back to be written out", () => {
  const { push } = clone();
  for (const command of ['cd "$DIR" && git push', 'for b in a b; do git push origin "$b"; done', "git push origin $(git branch --show-current)"]) {
    assert.match(push(command), /Write the folder and the branch out/, command);
  }
});

test("a command that sends no commits goes through", () => {
  const { push, commit } = clone();
  commit("a.mjs", CODE);
  for (const command of [
    "git status",
    "git stash push -q -- a.txt",
    "git push origin --delete feat/x",
    "git push origin :feat/x",
    "git push --tags",
    "git push origin refs/tags/v1",
    "git push --dry-run",
    'git commit -q -m "wip; git push later"',
    "cat > notes.md <<'EOF'\ngit push\nEOF\ngit status",
    "git commit -q -F - @'\ngit push\n'@",
  ]) {
    assert.equal(push(command), "", command);
  }
});

test("a check that breaks stops the push and says so", () => {
  const { dir, push, commit } = clone();
  commit("a.mjs", CODE);
  const [blob] = execFileSync("git", ["-C", dir, "rev-parse", "HEAD:a.mjs"], { encoding: "utf8" }).split("\n");
  rmSync(join(dir, ".git/objects", blob.slice(0, 2), blob.slice(2)), { force: true });
  assert.match(push(), /its check failed\. Tell the user/);
});

test("a session that never used the mode can push", () => {
  const { push, commit } = clone();
  commit("a.mjs", CODE);
  assert.equal(push("git push", { session_id: "0c42fb3a-0000" }), "");
});
