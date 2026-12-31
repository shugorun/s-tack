// Finds what a shell command pushes. It reads the forms agents write, not all of shell.

import { homedir } from "node:os";
import { resolve } from "node:path";
import { tryGit } from "./unseen.mjs";

const WORD = String.raw`(?:"[^"]*"|'[^']*'|[^\s;&|()"'])+`;
// What can stand before a command: timeout 20 git push, ! git push, A=1 git push
const PREFIX = String.raw`(?:(?:!|command|env|exec|nice|nohup|time|timeout)(?:\s+(?:-\S+|\d\S*))*|\w+=(?:${WORD})?)\s+`;
const START = String.raw`(?:^|[\n;&|({]|\b(?:if|elif|while|until|do|then|else)\b)\s*(?:${PREFIX})*`;
const CD = new RegExp(`${START}(?:cd|pushd|Set-Location)\\s+(${WORD})`, "g");
const PUSH = new RegExp(`${START}git(?:\\.exe)?((?:\\s+(?:-[Cc]\\s+${WORD}|--[\\w-]+(?:=\\S+)?))*)\\s+push\\b([^\\n;&|]*)`, "g");
const MOVES_BRANCH = /\bgit\b[^\n;&|]*?\s(?:commit|merge|pull|rebase|cherry-pick|revert|am|reset|switch|checkout)\b/;
// DIR="C:/x"; git -C "$DIR" push
const ASSIGNMENT = new RegExp(`(?:^|[\\n;&|({])\\s*\\$?(\\w+)\\s?=\\s?(${WORD})`, "g");
// Blocks that hold text for a file or a message, not commands. The rest of a bash block's first line is still command:
// git commit -F - <<'E' && git push
const BASH_BLOCK = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n(?:[\s\S]*?\n)?\s*\2(?=\W|$)/g;
const POWERSHELL_BLOCK = /@(['"])\r?\n[\s\S]*?\n\1@/g;
// A line that goes on in the next one, in bash and in PowerShell.
const LINE_BREAK = /[\\`]\r?\n/g;
// The text of a message can say anything, "git push" included.
const MESSAGE = /(\s(?:-[a-z]*m|--message|--title|--body)[ =]?)(?:"(?:\\[\s\S]|[^"\\])*"|'[^']*')/g;

const unquote = (word) => word.replace(/"([^"]*)"|'([^']*)'/g, "$1$2");

// Each result has the folder, the source ref and its commit, and the branch it goes to. The commit is empty when the
// folder or the ref is a variable or does not exist. settled is false when the same command first changes what the
// branch holds, because the hook runs before all of it.
export function pushes(command, cwd) {
  const text = expand(command.replace(BASH_BLOCK, "$3").replace(POWERSHELL_BLOCK, "").replace(LINE_BREAK, " ").replace(MESSAGE, "$1_"));
  return [...text.matchAll(PUSH)].flatMap((match) => {
    const [, options, args] = match;
    const before = text.slice(0, match.index);
    const dir = folder(before, options, cwd);
    const current = tryGit(dir, "branch", "--show-current");
    return refs(args, dir).map(([source, target = source]) => ({
      dir,
      source,
      checkedOut: source === "HEAD" || source === current,
      branch: target === "HEAD" ? current : target.replace(/^refs\/heads\//, ""),
      commit: tryGit(dir, "rev-parse", "-q", "--verify", `${source}^{commit}`),
      settled: !MOVES_BRANCH.test(before),
    }));
  });
}

function expand(text) {
  const variables = new Map([...text.matchAll(ASSIGNMENT)].map(([, name, value]) => [name, unquote(value)]));
  return text
    // PowerShell keeps a value with spaces in one piece without quotes, so an unquoted variable gets them here.
    .replace(/(?<=\s)\$(\w+)(?=[\s;&|)]|$)/g, (all, name) => (variables.has(name) ? `"${variables.get(name)}"` : all))
    .replace(/\$(?:\{(\w+)\}|(\w+))/g, (all, braced, bare) => variables.get(braced ?? bare) ?? all);
}

function folder(before, options, cwd) {
  const steps = [...before.matchAll(CD), ...options.matchAll(new RegExp(`-C\\s+(${WORD})`, "g"))].map((m) => unquote(m[1]));
  // Git Bash writes C:\ as /c/, which Windows programs do not know.
  const native = (path) => (process.platform === "win32" ? path.replace(/^\/([a-z])(?=\/|$)/i, "$1:/") : path);
  const home = (path) => path.replace(/^~(?=[\\/]|$)/, () => homedir());
  return steps.reduce((dir, step) => resolve(dir, native(home(step))), cwd);
}

// The [source, target] pairs that send commits.
function refs(args, dir) {
  const plain = args.replace(/\d?>>?\s*\S*/g, "").replace(/\s(-o|--push-option|--receive-pack|--exec|--repo)\s+\S+/g, " $1");
  const words = (plain.match(new RegExp(WORD, "g")) ?? []).map(unquote);
  const has = (...flags) => flags.some((flag) => words.includes(flag));
  const [, ...named] = words.filter((word) => !word.startsWith("-"));
  if (has("-d", "--delete", "-n", "--dry-run") || (has("--tags") && !named.length)) return [];
  if (has("--all", "--branches", "--mirror")) return tryGit(dir, "for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n").map((name) => [name]);
  return (named.length ? named : ["HEAD"])
    .map((ref) => ref.replace(/^\+/, "").split(":"))
    .filter(([source, target = source]) => source && !target.startsWith("refs/tags/"));
}
