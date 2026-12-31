#!/usr/bin/env node
// Records in the trail that a step has covered the code in a folder, or was skipped for it. The push hook reads the row.
// Usage: node record.mjs <trail> <step>[,<step>] <folder> <what it changed, or why it was skipped> [<commit>]
// The row covers the folder as it is now, or the commit when the pushed branch is not the one checked out there.

import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { STEPS, git, snapshot, unseen } from "./unseen.mjs";

const [trail, names, folder, what, commit] = process.argv.slice(2);
const steps = names?.split(",") ?? [];
if (!what || !steps.every((step) => step in STEPS)) {
  console.error(`usage: node record.mjs <trail> <${Object.keys(STEPS).join("|")}> <folder> <what it changed, or why it was skipped> [<commit>]`);
  process.exit(1);
}
const log = join(dirname(fileURLToPath(import.meta.url)), "../skills/show-me-your-work/scripts/log.mjs");
const tree = commit ? git(folder, ["rev-parse", `${commit}^{tree}`]).trim() : snapshot(folder);
for (const step of steps) {
  const files = [...unseen({ dir: folder, commit, step, trees: [] }).keys()];
  const scope = files.length ? files.join(", ") : "nothing to push yet";
  execFileSync(process.execPath, [log, trail, step, what, `before pushing ${scope}`, `code ${tree}`, "recorded"]);
  console.log(`Recorded ${step} for ${scope}. An edit after this needs the step again for the lines it changes.`);
}
