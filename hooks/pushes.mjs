// Finds what a shell command pushes. It reads the forms agents write, not all of shell.

import { homedir } from "node:os";
import { resolve } from "node:path";
import { git, tryGit } from "./unseen.mjs";

const WORD = String.raw`(?:"[^"]*"|'[^']*'|[^\s;&|()"'])+`;
// What can stand before a command: timeout 20 git push, ! git push, A=1 git push
const PREFIX = String.raw`(?:(?:!|command|env|exec|nice|nohup|time|timeout)(?:\s+(?:-\S+|\d\S*))*|\w+=(?:${WORD})?)\s+`;
const START = String.raw`(?:^|[\n;&|({]|\b(?:if|elif|while|until|do|then|else)\b)\s*(?:${PREFIX})*`;
const CD = new RegExp(`${START}(?:cd|pushd|Set-Location)\\s+(${WORD})`, "g");
// git and the options before its subcommand: git -P -C "a b" --no-pager
const GIT = String.raw`git(?:\.exe)?["']?((?:\s+(?:(?:-[Cc]|--(?:git-dir|work-tree|namespace|config-env|attr-source))\s+(?!-)${WORD}|-${WORD}))*)\s+`;
const PUSH = new RegExp(`${START}${GIT}push\\b([^\\n;&|]*)`, "g");
const MOVES_BRANCH = new RegExp(`\\b${GIT}(?:commit|merge|pull|rebase|cherry-pick|revert|am|reset|switch|checkout)(?![\\w-])`);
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

// Each result has the folder, the source ref and its commit, and the remote and branch it goes to. The commit is empty
// when the folder or the ref is a variable or does not exist, or when --git-dir names the repository. settled is false
// when the same command first changes what the branch holds, because the hook runs before all of it. lands is true when
// the push puts work on the trunk.
export function pushes(command, cwd) {
  const text = expand(command.replace(BASH_BLOCK, "$3").replace(POWERSHELL_BLOCK, "").replace(LINE_BREAK, " ").replace(MESSAGE, "$1_"));
  return [...text.matchAll(PUSH)].flatMap((match) => {
    const [, options, args] = match;
    const before = text.slice(0, match.index);
    const dir = folder(before, options, cwd);
    const current = tryGit(dir, "branch", "--show-current");
    // Where a push without a branch goes, such as origin/feat/x. Empty before the first push.
    const [, usualRemote = "origin", usualBranch = current] = /^([^/]+)\/(.+)$/.exec(tryGit(dir, "rev-parse", "--abbrev-ref", "@{push}")) ?? [];
    const { remote = usualRemote, pairs } = refs(args, dir, usualBranch);
    return pairs.map(([source, target = source]) => {
      const branch = target === "HEAD" ? current : target.replace(/^refs\/heads\//, "");
      const commit = options.includes("--git-dir") ? "" : tryGit(dir, "rev-parse", "-q", "--verify", `${source}^{commit}`);
      return {
        dir,
        source,
        checkedOut: source === "HEAD" || source === current,
        remote,
        branch,
        commit,
        settled: !MOVES_BRANCH.test(before),
        lands: commit !== "" && branch === trunk(dir, remote, branch) && isNew(dir, remote, branch, commit),
      };
    });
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

// The remote's default branch. Empty when the remote is, so the first push to a new repository is free.
function trunk(dir, remote, branch) {
  const known = tryGit(dir, "symbolic-ref", "-q", "--short", `refs/remotes/${remote}/HEAD`);
  if (known) return known.slice(remote.length + 1);
  try {
    const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };
    const answer = git(dir, ["ls-remote", "--symref", remote, "HEAD"], { env, timeout: 15_000 });
    return /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(answer)?.[1] ?? "";
  } catch {
    return /^(main|master)$/.test(branch) ? branch : "";
  }
}

// Whether the push would bring commits that are on no trunk yet. A fork that catches up with its source brings none.
function isNew(dir, remote, branch, commit) {
  const there = tryGit(dir, "rev-parse", "-q", "--verify", `refs/remotes/${remote}/${branch}`);
  return tryGit(dir, "rev-list", "-n1", commit, "--not", "--glob=refs/remotes/*/HEAD", ...(there ? [there] : [])) !== "";
}

// The remote, and the [source, target] pairs that send commits.
function refs(args, dir, usualBranch) {
  const plain = args.replace(/\s#.*/, "").replace(/\d?>>?\s*\S*/g, "").replace(/\s(-o|--push-option|--receive-pack|--exec|--repo)\s+\S+/g, " $1");
  const words = (plain.match(new RegExp(WORD, "g")) ?? []).map(unquote);
  const has = (...flags) => flags.some((flag) => words.includes(flag));
  const [remote, ...named] = words.filter((word) => !word.startsWith("-"));
  if (has("-d", "--delete", "-n", "--dry-run") || (has("--tags") && !named.length)) return { remote, pairs: [] };
  if (has("--all", "--branches", "--mirror")) return { remote, pairs: tryGit(dir, "for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n").map((name) => [name]) };
  const pairs = (named.length ? named : [`HEAD:${usualBranch}`])
    .map((ref) => ref.replace(/^\+/, "").split(":"))
    .filter(([source, target = source]) => source && !target.startsWith("refs/tags/"));
  return { remote, pairs };
}
