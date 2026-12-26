---
name: setup-pstack
description: Configure which models pstack uses per role and at what reasoning budget. Detects your available models and writes an always-applied rule that overrides the skill defaults. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

Write `~/.claude/rules/pstack-models.md`, the rule that sets pstack's model per role. Claude Code loads every `.md` file in `~/.claude/rules/` into each new session.

## Steps

First run `node --version`. s-tack's hooks, and most of its scripts, need Node 24 or later on PATH. When it is missing or older, tell the user to install Node 26 from <https://nodejs.org/en/download>, then go on with the steps.

### 1. Detect available models

List the `model` values the `Agent` tool schema accepts, each with the `effort` values it lists. That is the dependable source. A detected value is `<model> <effort>`, such as `opus xhigh`. When Codex is ready, as [arena's Codex seats](../arena/SKILL.md#codex-seats) defines it, `codex low` through `codex xhigh` are detected too. When Codex is logged in but its Windows sandbox is not set up, tell the user to set it up with the Codex Windows docs, <https://developers.openai.com/codex/windows>. If you cannot detect any, ask the user to paste the models they have. Never write a real value you have not confirmed is available. The aliases `inherit-parent` and `auto` are always valid.

### 2. Load current state

The default role-to-model mapping is the rule shape in step 5. If `~/.claude/rules/pstack-models.md` exists, read it and treat its `# budget` line and its role values as the current choices. Otherwise start from the defaults. A line whose role is not in step 5, such as `hardest tasks`, `architect runners`, `reflect tooling`, or `why investigators`, is from a retired role. Drop it.

A rule written for Cursor's pstack names Cursor slugs. Replace its old defaults first, matching the slugs as written:

- In a panel role (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`), a `gemini-4-neon-high` entry, or a `gemini-4-*` entry other than `gemini-4-neon-*`, becomes `codex xhigh`, or `inherit-parent` when Codex is not detected. A Gemini 4 Neon entry at another level is the user's choice.
- Without a `# defaults: 3` line, an `arena cross-judge pool` of exactly one Fable, one Opus, and one Gemini entry takes step 5's list, and `# budget: unlimited` becomes `large`, because no role runs above `xhigh`.
- Without `# defaults: 2` either, a `grok-*` entry in `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, or `swarm workers` takes the role's step 5 default. A panel list of exactly one Opus entry and one `grok-*` entry takes step 5's list, and any other `grok-*` entry in a list becomes `opus high`.

Then read each slug left: `claude-<family>-<version>-<effort>[-fast]` as `<family> <effort>`, and `gemini-*` as `codex` at the slug's effort, or `inherit-parent` when Codex is not detected. Every other value is the user's choice and stays, including every `inherit-parent` or `auto` value. Tell the user which values you replaced.

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Prefer `AskUserQuestion` over free text, or ask in plain text where it is absent, as in `claude -p`. Offer these three options with these exact labels, and name the current budget when the rule records one. With no rule, say that `large` matches the skill defaults.

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) Apply it.** Build the working table from the skill defaults, and on a re-run keep any role you changed by family, list, or alias (`inherit-parent`, `auto`). A value's family is its model, so Fable is its own family. Each role has a target effort, which is its default's effort moved by the budget. `large` keeps it, `medium` lowers it one step, and `small` lowers it two steps, on the ladder `xhigh` > `high` > `medium` > `low`. No role runs above `xhigh`, and a target at the bottom stays there. Most defaults are at `xhigh`, and each budget label names where those land. Set the effort, the last token, of every real value in the role, panel entries included, to the role's target. If the result is not detected, use the same family's detected value with the highest effort at or below the target, else mark the role as needing a choice. `inherit-parent` and `auto` do not change. So `medium` turns `opus xhigh` into `opus high` and `opus high` into `opus medium`, and `small` turns them into `opus medium` and `opus low`. A `codex` entry in a panel role takes its own target, `xhigh` moved by the budget, so `large` keeps `codex xhigh`, `medium` writes `codex high`, and `small` writes `codex medium`.

**(c) Show the roles and confirm.** Show every role with its model, marking any real value not detected as needing a choice. Also list each line step 2 dropped. Ask whether to accept as-is or change specific roles, offering the detected values at `xhigh` or below plus `inherit-parent` and `auto` (both mean the role runs on the parent chat model) as the options, through `AskUserQuestion` where it exists. For panel roles (`arena runners`, `interrogate reviewers`) the value is a list, and one subagent runs per entry, alias entries included, so the list length sets the count. `arena cross-judge pool` is also a list, but Arena runs one judge: the first value from a vendor other than the parent's that no arena runner uses, else the first from another vendor. List it in order of preference. Fable and the other Claude models are one vendor. An `inherit-parent` or `auto` value never judges. `swarm workers` is the default model for every worker unless a race or comparison assigns another model per arm.

### 4. Validate

Every real value written must be detected and at `xhigh` or below. `inherit-parent` and `auto` always pass. If a chosen real value is not available, stop and ask again.

### 5. Write the rule

Write `~/.claude/rules/pstack-models.md` with no frontmatter: the comment lines, the `# defaults: 3` line, a `# budget` line with the chosen label and the effort that label names, and one line per role, using the labels poteto-mode uses. Overwrite the whole file so re-runs stay idempotent. Never put the role lines in `CLAUDE.md` or `AGENTS.md`. With Codex not detected, each `codex xhigh` below is `inherit-parent`. Shape:

```
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model (omit the Agent `model` and spawn `general-purpose`). Alias entries in a panel list still count toward its fan-out.
# defaults: 3
# budget: large (xhigh)
feature, refactoring: opus xhigh
bug-fix: opus xhigh
perf-issue: opus xhigh
hillclimb: opus xhigh
judgment and prose: opus xhigh
arena runners: fable high, opus high, codex xhigh
arena cross-judge pool: opus high, codex xhigh
swarm workers: opus high
interrogate reviewers: fable high, opus high, codex xhigh
```

### 6. Confirm

Tell the user the rule was written and that it applies to new sessions. Re-running this skill updates it.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /s-tack:create-verification-skill." On yes, follow [create-verification-skill](../create-verification-skill/SKILL.md). On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /s-tack:create-formal-verification-skill." On yes, follow [create-formal-verification-skill](../create-formal-verification-skill/SKILL.md). On no, move on without pushing.
