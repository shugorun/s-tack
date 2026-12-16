---
name: swarm
description: "Fan out N parallel workers, drain them, and return one report. Use for /swarm, 'swarm this', or parallel coverage, races, gauntlets, and exploration."
disable-model-invocation: true
---

# Swarm

## Start

Open the session's task list with one entry per phase before launching anything.

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the swarm must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. Pick the worker model from the `swarm workers` line in `~/.claude/rules/pstack-models.md`, or `opus high` when the rule or that line is missing. A value `<model> <effort>` sets the `Agent`'s `model` and `effort`, and a `codex` value is a [Codex seat](../arena/SKILL.md#codex-seats). For `auto` or `inherit-parent`, leave `model` out so the workers run on the parent model. If `Agent` rejects the model, use the default, and if it rejects that too, leave `model` out. Say so either way. For a model race, name each arm's model up front. Pick each subagent's reasoning level for the job, per poteto-mode's [Subagents](../poteto-mode/SKILL.md#subagents) section.
4. Give each worker its own writable output when it writes. When workers verify or measure commits, each brief names the exact SHAs. A measurement brief also names the method (sample count, what one sample is, order). The worker records both in its result.

## Phase B: Fan out

Spawn all N workers in one message as `general-purpose` agents with `isolation: "worktree"` and the step 3 model, left unset for `auto` or `inherit-parent`. Leave out `isolation` only when the worker must work in the current checkout itself. A worker that must start from another branch or commit is told to check it out first.

Every brief stands alone. Include the goal, scope, exact slice or race arm, how to verify, and what to report. Reports use `PASS`, `ISSUES`, or `BLOCKED` with evidence. A worker that can prove a defect reports `ISSUES` and lists every issue it can prove, not only the first.

If a worker drops out, proceed with N-1 and note it.

## Phase C: Aggregate

Read the terminal results. Drop a result that does not record the SHAs and method its brief names, and respawn that worker once. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front. Use first pass, rank all, or best-of. Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
