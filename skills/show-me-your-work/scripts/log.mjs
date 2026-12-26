#!/usr/bin/env node
// Appends one row to a show-me-your-work decision log (TSV).
// Usage: node log.mjs <logfile> <phase> <decision> <why> <evidence> <result>

import { appendFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";

const [logfile, ...cells] = process.argv.slice(2);
if (cells.length !== 5) {
  console.error("usage: node log.mjs <logfile> <phase> <decision> <why> <evidence> <result>");
  process.exit(1);
}

// A spreadsheet runs a cell that starts with one of these as a formula, and cells can hold text from outside
// the run, such as a PR title. The quote makes it plain text.
const clean = (cell) => cell.replace(/[\t\r\n]/g, " ").replace(/^(?=[=+\-@])/, "'");

mkdirSync(dirname(logfile), { recursive: true });
// Only ever append. If a network mount hides an existing log from this check, the cost is a stray header, not the rows.
if (!existsSync(logfile) || statSync(logfile).size === 0) {
  appendFileSync(logfile, "ts\tphase\tdecision\twhy\tevidence\tresult\n");
}
const ts = new Date().toISOString().replace(/\.\d+Z$/, "Z");
appendFileSync(logfile, `${[ts, ...cells.map(clean)].join("\t")}\n`);
