#!/usr/bin/env node
// Checks the docs of the plugin at <dir> (default: cwd):
//   1. every relative Markdown link in a tracked .md file points at a file or folder that exists
//   2. every skill folder under skills/ is named somewhere in docs/guide/, and every one but the principle-*
//      skills is also named in skills/poteto-help/SKILL.md
//   3. plugin.json and .claude-plugin/plugin.json are identical
// Prints one line per problem and exits 1 when there is any.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? ".");
const problems = [];

const tracked = execFileSync("git", ["-C", root, "ls-files", "-z", "*.md"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const linkPattern = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
for (const file of tracked) {
  const text = readFileSync(join(root, file), "utf8").replace(/```[\s\S]*?```/g, "");
  for (const [, raw] of text.matchAll(linkPattern)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("#") || raw.startsWith("<")) continue;
    const target = decodeURI(raw.split("#")[0]);
    if (!target) continue;
    if (!existsSync(resolve(join(root, dirname(file)), target))) {
      problems.push(`broken link: ${file} -> ${raw}`);
    }
  }
}

const skillsDir = join(root, "skills");
const skills = readdirSync(skillsDir).filter(
  (name) => statSync(join(skillsDir, name)).isDirectory() && existsSync(join(skillsDir, name, "SKILL.md")),
);
const help = readFileSync(join(skillsDir, "poteto-help", "SKILL.md"), "utf8");
const guideDir = join(root, "docs", "guide");
const guide = readdirSync(guideDir)
  .filter((name) => name.endsWith(".md"))
  .map((name) => readFileSync(join(guideDir, name), "utf8"))
  .join("\n");
const named = (text, skill) => new RegExp(`(/|skills/)${skill}(?![\\w-])`).test(text);
for (const skill of skills) {
  if (skill === "poteto-help") continue;
  // poteto-help covers the principle-* skills as a group and sends readers to guide page 8.
  if (!skill.startsWith("principle-") && !named(help, skill)) problems.push(`skill not named in skills/poteto-help/SKILL.md: ${skill}`);
  if (!named(guide, skill)) problems.push(`skill not named in docs/guide/: ${skill}`);
}

const manifest = join(root, "plugin.json");
const claudeManifest = join(root, ".claude-plugin", "plugin.json");
if (readFileSync(manifest, "utf8") !== readFileSync(claudeManifest, "utf8")) {
  problems.push("plugin.json and .claude-plugin/plugin.json differ");
}

for (const problem of problems) console.log(problem);
console.log(`${problems.length} problem(s) in ${tracked.length} Markdown files and ${skills.length} skills`);
process.exit(problems.length ? 1 : 0);
