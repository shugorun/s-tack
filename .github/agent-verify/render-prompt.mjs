#!/usr/bin/env node
// Fills the verifier prompt from the environment and prints `prompt` and `schema` as GitHub step outputs.
// Values go in by plain string replacement, so nothing in them is evaluated.

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const names = ["PR", "REPO", "HEAD_SHA", "PR_BASE_SHA", "MAIN_SHA", "CHECKS_BASE", "CHECKS_HEAD"];

const template = readFileSync(join(here, "prompt.md"), "utf8");
for (const [, name] of template.matchAll(/\{\{([A-Z_]+)\}\}/g)) {
  if (!names.includes(name)) throw new Error(`prompt.md has an unknown placeholder {{${name}}}`);
}
for (const name of names) {
  if (!process.env[name]) throw new Error(`${name} is not set`);
}
// One pass over the template, so a value that happens to contain {{NAME}} is left as it is.
const prompt = template.replace(/\{\{([A-Z_]+)\}\}/g, (_, name) => process.env[name]);

const schema = JSON.stringify(JSON.parse(readFileSync(join(here, "verdict.schema.json"), "utf8")));
if (schema.includes("'")) throw new Error("the schema must not contain a single quote");

for (const [key, value] of [["prompt", prompt], ["schema", schema]]) {
  const delimiter = `EOF_${randomUUID()}`;
  process.stdout.write(`${key}<<${delimiter}\n${value}\n${delimiter}\n`);
}
