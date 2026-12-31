// Finds what a shell command pushes. It reads the forms agents write, not all of shell.

import { resolve } from "node:path";
import { tryGit } from "./unseen.mjs";

const WORD = String.raw`(?:"[^"]*"|'[^']*'|[^\s;&|()"']+)`;
const START = String.raw`(?:^|[\n;&|({]|\b(?:do|then|else)\b)\s*`;
const CD = new RegExp(`${START}(?:cd|pushd|Set-Location)\\s+(${WORD})`, "g");
// These make commits that do not exist yet when the hook runs.
const COMMITS = /\bgit\b[^\n;&|]*\s(?:commit|merge|pull|rebase|cherry-pick|revert|am)\b/;
const SWITCH = /\bgit\b[^\n;&|]*\s(?:switch|checkout)\s+(?:-\S+\s+)*([^\s;&|-][^\s;&|]*)(?!\s+--\s)/g;
const PUSH = new RegExp(`${START}git((?:\\s+(?:-[Cc]\\s+${WORD}|--[\\w-]+(?:=\\S+)?))*)\\s+push\\b([^\\n;&|]*)`, "g");
// Blocks that hold text for a file or a message, not commands. The rest of a bash block's first line is still command:
// git commit -F - <<'E' && git push
const BASH_BLOCK = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n(?:[\s\S]*?\n)?\s*\2(?=\W|$)/g;
const POWERSHELL_BLOCK = /@(['"])\r?\n[\s\S]*?\n\1@/g;

// The text of a message can say anything, "git push" included.
const MESSAGE = /(\s(?:-[a-z]*m|--message|--title|--body)[ =]?)(?:"(?:\\[\s\S]|[^"\\])*"|'[^']*')/g;

// DIR="C:/x"; git -C "$DIR" push
const ASSIGNMENT = new RegExp(`${START}\\$?(\\w+)\\s?=\\s?(${WORD})`, "g");

const unquote = (word) => word.replace(/^(["'])(.*)\1$/, "$2");

// Each result has the folder, what it sends, and the branch it sends that to. No commit means the folder as it is now,
// because the command commits first. readable is false when the folder or the branch is a variable or does not exist.
export function pushes(command, cwd) {
  const code = command.replace(BASH_BLOCK, "$3").replace(POWERSHELL_BLOCK, "").replace(MESSAGE, "$1_");
  const variables = new Map([...code.matchAll(ASSIGNMENT)].map(([, name, value]) => [name, unquote(value)]));
  // PowerShell keeps a value with spaces in one piece without quotes, so an unquoted variable gets them here.
  const text = code
    .replace(/(?<=\s)\$(\w+)(?=[\s;&|)]|$)/g, (all, name) => (variables.has(name) ? `"${variables.get(name)}"` : all))
    .replace(/\$(?:\{(\w+)\}|(\w+))/g, (all, braced, bare) => variables.get(braced ?? bare) ?? all);
  return [...text.matchAll(PUSH)].flatMap((match) => {
    const [, options, args] = match;
    const before = text.slice(0, match.index);
    const dir = folder(before, options, cwd);
    const switched = [...before.matchAll(SWITCH)].at(-1)?.[1];
    const current = switched ?? tryGit(dir, "branch", "--show-current");
    return refs(args).map(([source, target = source]) => {
      const here = source === "HEAD" || source === current;
      const branch = target === "HEAD" ? current : target.replace(/^refs\/heads\//, "");
      if (here && COMMITS.test(before)) return { dir, branch, readable: Boolean(tryGit(dir, "rev-parse", "--git-dir")) };
      const names = here ? [switched, "HEAD"] : [source];
      const commit = names.map((name) => name && tryGit(dir, "rev-parse", "-q", "--verify", `${name}^{commit}`)).find(Boolean);
      return { dir, branch, commit, source: here && !switched ? undefined : source, readable: Boolean(commit) };
    });
  });
}

function folder(before, options, cwd) {
  const steps = [...before.matchAll(CD), ...options.matchAll(new RegExp(`-C\\s+(${WORD})`, "g"))].map((m) => unquote(m[1]));
  // Git Bash writes C:\ as /c/, which Windows programs do not know.
  const native = (path) => (process.platform === "win32" ? path.replace(/^\/([a-z])(?=\/|$)/i, "$1:/") : path);
  return steps.reduce((dir, step) => resolve(dir, native(step)), cwd);
}

// The [source, target] pairs that send commits.
function refs(args) {
  const words = (args.replace(/\d?>>?\s*\S*/g, "").replace(/\s(-o|--push-option|--receive-pack|--exec|--repo)\s+\S+/g, " $1").match(new RegExp(WORD, "g")) ?? []).map(unquote);
  const flags = words.filter((word) => word.startsWith("-"));
  const [, ...named] = words.filter((word) => !word.startsWith("-"));
  if (flags.some((flag) => /^(-d|--delete|-n|--dry-run)$/.test(flag)) || (flags.includes("--tags") && !named.length)) return [];
  return (named.length ? named : ["HEAD"])
    .map((ref) => ref.replace(/^\+/, "").split(":"))
    .filter(([source, target = source]) => source && !target.startsWith("refs/tags/"));
}
