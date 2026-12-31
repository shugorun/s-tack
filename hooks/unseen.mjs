// Finds the lines of code that a push would send and a step has not covered. A step covers the code that was in the
// folder when it was recorded, kept as a git tree, so a later edit needs the step again and a rebase does not.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PROSE_OR_DATA = /\.(mdx?|txt|rst|adoc|json|jsonl|csv|tsv|svg|lock|snap|map)$|-lock\.\w+$|\.min\.\w+$/i;
// Larger files are generated or data. Snapshots skip them too, so that git does not store a copy.
const MAX_BYTES = 1_000_000;
// Loose on purpose: a false match asks for a look at one more line, and a miss lets a comment through.
const HASH_FILES = /\.(py|pyi|sh|bash|zsh|fish|rb|pl|r|jl|ya?ml|toml|cfg|conf|ini|env|tf|nix|exs?|mk|ps1|psm1)$|(^|\/)([A-Z]\w*file|\.[^/]+)$/i;
const HASH = { comment: /(^|\s|<)#(?!!)|"""|'''/, tail: /(^|\s+)#.*$/ };
const SLASH = { comment: /(^|[^:])\/\/|\/\*|^\*|(^|\s)--\s|<!--/, tail: /(^|\s+)(\/\/|\/\*).*$/ };
const style = (path) => (HASH_FILES.test(path) ? HASH : SLASH);

// What a step judges in a line. An empty result means that the line is not its concern.
export const STEPS = {
  // Without the comment beside the code, because no-comments may delete it after deslop has run.
  deslop: (line, path) => line.replace(style(path).tail, "").trim(),
  "no-comments": (line, path) => (style(path).comment.test(line.trim()) ? line.trim() : ""),
};

export function git(dir, args, options) {
  return execFileSync("git", ["-C", dir, "-c", "core.quotePath=false", ...args], {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    maxBuffer: 2 ** 30,
    ...options,
  });
}

export function tryGit(dir, ...args) {
  try {
    return git(dir, args).trim();
  } catch {
    return "";
  }
}

// The code in the folder as it is now, committed or not. It works on a copy of the index, so the user's stays as it is.
export function snapshot(dir) {
  const root = git(dir, ["rev-parse", "--show-toplevel"]).trim();
  const index = git(root, ["rev-parse", "--path-format=absolute", "--git-path", "index"]).trim();
  const temp = mkdtempSync(join(tmpdir(), "s-tack-index-"));
  try {
    const copy = join(temp, "index");
    if (existsSync(index)) copyFileSync(index, copy);
    const env = { ...process.env, GIT_INDEX_FILE: copy };
    const changed = git(root, ["ls-files", "-z", "--modified", "--others", "--exclude-standard"]).split("\0").filter((path) => {
      const stat = path && statSync(join(root, path), { throwIfNoEntry: false });
      return stat && stat.isFile() && stat.size <= MAX_BYTES && !PROSE_OR_DATA.test(path);
    });
    git(root, ["update-index", "--add", "-z", "--stdin"], { env, input: changed.map((path) => `${path}\0`).join("") });
    return git(root, ["write-tree"], { env }).trim();
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// Returns path → line numbers. Without a commit, it looks at the folder as it is now. trees are what the step covered.
export function unseen({ dir, commit, step, trees }) {
  const tree = commit ?? snapshot(dir);
  const outgoing = addedLines(dir, commit, tree);
  const paths = [...outgoing.keys()].sort();
  const covered = trees.map((old) => readFiles(dir, old, paths));
  const judged = STEPS[step];
  const result = new Map();
  for (const [path, lines] of readFiles(dir, tree, paths)) {
    const known = new Set(covered.flatMap((files) => (files.get(path) ?? []).map((line) => judged(line, path))));
    const numbers = lines.flatMap((line, i) => {
      const text = judged(line, path);
      return outgoing.get(path).has(line) && /[\p{L}\p{N}]/u.test(text) && !known.has(text) ? [i + 1] : [];
    });
    if (numbers.length) result.set(path, numbers);
  }
  return result;
}

// The lines that commits on no remote added, plus the uncommitted ones when there is no commit to look at.
function addedLines(dir, commit, tree) {
  const plain = ["-U0", "--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/"];
  const head = commit ?? tryGit(dir, "rev-parse", "-q", "--verify", "HEAD");
  const emptyTree = () => git(dir, ["hash-object", "-t", "tree", "--stdin"], { input: "" }).trim();
  const diffs = [
    head && git(dir, ["log", "-p", ...plain, "--no-merges", "--format=", head, "--not", "--remotes"]),
    !commit && git(dir, ["diff", ...plain, head || emptyTree(), tree]),
  ];
  const lines = new Map();
  let path;
  for (const line of diffs.filter(Boolean).join("\n").split("\n")) {
    if (line.startsWith("+++ ")) path = line.slice("+++ b/".length).replace(/\t$/, "");
    else if (line.startsWith("+") && !PROSE_OR_DATA.test(path)) {
      if (!lines.has(path)) lines.set(path, new Set());
      lines.get(path).add(line.slice(1).replace(/\r$/, ""));
    }
  }
  return lines;
}

function readFiles(dir, tree, paths) {
  const out = git(dir, ["cat-file", "--batch"], { input: Buffer.from(paths.map((path) => `${tree}:${path}\n`).join("")), encoding: "buffer" });
  const files = new Map();
  let at = 0;
  for (const path of paths) {
    const end = out.indexOf("\n", at);
    const size = Number(/ blob (\d+)$/.exec(out.toString("utf8", at, end))?.[1] ?? NaN);
    at = end + 1;
    if (Number.isNaN(size)) continue;
    if (size <= MAX_BYTES) files.set(path, out.toString("utf8", at, at + size).split(/\r?\n/));
    at += size + 1;
  }
  return files;
}

// 1-3, 7
export function ranges(numbers) {
  const runs = [];
  for (const n of numbers) {
    if (runs.at(-1)?.[1] === n - 1) runs.at(-1)[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([from, to]) => (from === to ? from : `${from}-${to}`)).join(", ");
}
