#!/usr/bin/env node
// Records in the trail what the push hook asks for.
// Usage: node record.mjs <trail> <step>[,<step>] <folder> <what it changed, or why it was skipped> [<commit>]
//   A step has covered the code in the folder as it is now, or was skipped for it.
//   Name the commit when the pushed branch is not the one checked out there.
// Usage: node record.mjs <trail> direct-push <folder> <the user's whole sentence> [<commit>]
//   The user said that the last commit goes to the trunk without a pull request.

import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { STEPS, git, snapshot, unseen } from "./unseen.mjs";

const [trail, names, folder, what, commit] = process.argv.slice(2);
const steps = names?.split(",") ?? [];
const direct = names === "direct-push";
if (!what?.trim() || !(direct || steps.every((step) => step in STEPS))) {
  console.error(`usage: node record.mjs <trail> <${Object.keys(STEPS).join("|")}> <folder> <what it changed, or why it was skipped> [<commit>]
       node record.mjs <trail> direct-push <folder> <the user's whole sentence> [<commit>]`);
  process.exit(1);
}
const log = join(dirname(fileURLToPath(import.meta.url)), "../skills/show-me-your-work/scripts/log.mjs");
const add = (...cells) => execFileSync(process.execPath, [log, trail, ...cells, "recorded"]);
if (direct) {
  const sha = git(folder, ["rev-parse", "--verify", `${commit ?? "HEAD"}^{commit}`]).trim();
  add("direct-push", what, "the user said so in this chat", `commit ${sha}`);
  console.log(`Recorded the user's words for ${sha.slice(0, 9)}. Another commit needs its own record.`);
  process.exit();
}
const tree = commit ? git(folder, ["rev-parse", `${commit}^{tree}`]).trim() : snapshot(folder);
for (const step of steps) {
  const files = [...unseen({ dir: folder, commit, step, trees: [] }).keys()];
  const scope = files.length ? files.join(", ") : "nothing to push yet";
  add(step, what, `before pushing ${scope}`, `code ${tree}`);
  console.log(`Recorded ${step} for ${scope}. An edit after this needs the step again for the lines it changes.`);
}
