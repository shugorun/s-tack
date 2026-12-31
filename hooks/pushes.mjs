// Finds the branches that a shell command pushes, and when each was last pushed. It reads the forms agents write, not
// all of shell: a folder or branch it cannot read, such as "$DIR", comes back as branch "" that was never pushed.

import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const WORD = String.raw`(?:"[^"]*"|'[^']*'|[^\s;&|()"']+)`;
const START = String.raw`(?:^|[\n;&|({]|\b(?:do|then|else)\b)\s*`;
const CD = new RegExp(`${START}(?:cd|pushd|Set-Location)\\s+(${WORD})`, "g");
const PUSH = new RegExp(`${START}git((?:\\s+(?:-[Cc]\\s+${WORD}|--[\\w-]+(?:=\\S+)?))*)\\s+push\\b([^\\n;&|]*)`, "g");
// Blocks that hold text for a file or a message, not commands. The rest of a bash block's first line is still command:
// git commit -F - <<'E' && git push
const BASH_BLOCK = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n(?:[\s\S]*?\n)?\s*\2(?=\W|$)/g;
const POWERSHELL_BLOCK = /@(['"])\r?\n[\s\S]*?\n\1@/g;

const unquote = (word) => word.replace(/^(["'])(.*)\1$/, "$2");

export function pushes(command, cwd) {
  const text = command.replace(BASH_BLOCK, "$3").replace(POWERSHELL_BLOCK, "");
  return [...text.matchAll(PUSH)].flatMap((match) => {
    const [, options, args] = match;
    const dir = folder(text.slice(0, match.index), options, cwd);
    const { remote, branches } = targets(args);
    return branches.map((name) => {
      const branch = name === "HEAD" ? git(dir, "branch", "--show-current") : name;
      return { branch, last: lastPush(dir, remote, branch) };
    });
  });
}

function folder(before, options, cwd) {
  const steps = [...before.matchAll(CD), ...options.matchAll(new RegExp(`-C\\s+(${WORD})`, "g"))].map((m) => unquote(m[1]));
  // Git Bash writes C:\ as /c/, which Windows programs do not know.
  const native = (path) => (process.platform === "win32" ? path.replace(/^\/([a-z])(?=\/|$)/i, "$1:/") : path);
  return steps.reduce((dir, step) => resolve(dir, native(step)), cwd);
}

function targets(args) {
  const words = (args.replace(/\d?>>?\s*\S*/g, "").match(new RegExp(WORD, "g")) ?? []).map(unquote);
  const flags = words.filter((word) => word.startsWith("-"));
  const [remote = "origin", ...refs] = words.filter((word) => !word.startsWith("-"));
  const sendsNoCommits = flags.some((flag) => /^(-d|--delete|-n|--dry-run)$/.test(flag)) || (flags.includes("--tags") && !refs.length);
  if (sendsNoCommits) return { remote, branches: [] };
  const branches = (refs.length ? refs : ["HEAD"])
    .map((ref) => ref.replace(/^\+/, "").split(":"))
    .filter(([source, target = source]) => source && !target.startsWith("refs/tags/"))
    .map(([source, target = source]) => (/[$`]/.test(target) ? "" : target.replace(/^refs\/heads\//, "")));
  return { remote, branches };
}

// Git logs "update by push" on its copy of a remote branch only when a push succeeds, so a rejected push or someone
// else's push does not count.
function lastPush(dir, remote, branch) {
  if (!branch) return 0;
  const entry = git(dir, "log", "-g", "-1", "--grep-reflog=update by push", "--date=iso-strict", "--format=%gd", `refs/remotes/${remote}/${branch}`, "--");
  return Date.parse(/@\{(.+)\}$/.exec(entry)?.[1]) || 0;
}

function git(dir, ...args) {
  try {
    return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}
