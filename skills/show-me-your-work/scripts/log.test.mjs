import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const add = (...args) => spawnSync(process.execPath, [join(import.meta.dirname, "log.mjs"), ...args], { encoding: "utf8" });
const newLog = () => join(mkdtempSync(join(tmpdir(), "s-tack log ")), "new folder", "decisions.tsv");
const rows = (file) => readFileSync(file, "utf8").trimEnd().split("\n").map((line) => line.split("\t"));

test("the first row creates the folder and one header, and later rows append", () => {
  const file = newLog();
  add(file, "build", "one", "why", "abc123", "green");
  add(file, "build", "two", "why", "abc124", "green");
  const [header, first, second, ...rest] = rows(file);
  assert.deepEqual(header, ["ts", "phase", "decision", "why", "evidence", "result"]);
  assert.match(first[0], /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.deepEqual([first[2], second[2], rest.length], ["one", "two", 0]);
});

test("a cell stays on one line and never starts a formula", () => {
  const file = newLog();
  add(file, "build", "a\tb\r\nc", "=1+1", "@x", "-3%");
  assert.deepEqual(rows(file)[1].slice(2), ["a b  c", "'=1+1", "'@x", "'-3%"]);
});

test("a missing cell is an error and writes nothing", () => {
  const file = newLog();
  assert.equal(add(file, "build", "one", "why", "evidence").status, 1);
  assert.throws(() => readFileSync(file));
});
