---
name: no-prose
description: "Audit unstructured agent-facing prose, replace enforceable rules with code, types, lints, and tests, and prune remaining text by blinded ablation. Use for /no-prose."
disable-model-invocation: true
---

# No prose

Keep agent-facing text only where it proves its value. Replace enforceable rules with code, types, lints, or tests, and prune the rest by blinded ablation. Scope is the repository root, or the directories and files the caller names.

## 1. Inventory and classify

List every unstructured agent-facing file in scope: `CLAUDE.md`, `AGENTS.md`, `.claude/rules/**`, `.claude/skills/**`, `.claude/agents/**`, and architecture or spec docs. When several files are in scope, record each file's byte size and the total, before and after edits. Classify each claim, not each file, as restating code or types, mechanically enforceable, or a judgment call that cannot be encoded.

## 2. Enforce first, then delete dead prose

Apply [principle-encode-lessons-in-structure](../principle-encode-lessons-in-structure/SKILL.md) before ablating any prose.

1. Delete claims that restate code, types, package scripts, or rules that a linter or compiler check already enforces.
2. Turn the other mechanically enforceable claims in scope into types, typed APIs, lints whose error names the replacement, or tests. Show that each new check fails on a real violation, then delete all of the prose it replaces. Never keep prose beside its check.
3. Never delete an operational, runtime, or security rule because of a sketch of code you did not inspect or edit. Keep operational, risk, and policy guardrails until code that enforces them exists and passes verification.
4. Shrink always-loaded files such as `CLAUDE.md` and `AGENTS.md` to the short survivors that no check can catch. Keep task-specific judgment in skills or path-scoped rules that load on demand, not in always-loaded files.

Stop here and reply briefly, with no ablation section or byte counts, when no prose survives this step, or when a single short file's only survivors are brief guardrails that cannot be encoded. When the caller asked only for an audit and several files were pruned, end with a one-line pointer to Step 3 for the surviving prose, not a plan you did not run.

## 3. Run a blinded ablation on surviving prose

Follow the [Eval playbook](../poteto-mode/playbooks/eval.md) for blinding and grading.

1. Pick 1 or 2 representative real tasks from the repository, each with an objective rubric and automated stress or probe tests.
2. Preregister the prune rule before any condition runs. For example, drop the larger text set unless its median beats the smaller set by at least 2 points with no probe regressions.
3. Run 3 fresh, isolated replicates per condition, each on a clean commit that differs from the other conditions only in the text under test:
   - A: the full current instructions and skills.
   - B: domain-only instructions.
   - C: minimal root instructions only, with no skills and no extra docs.
4. Audit every run's raw transcript for the files it actually opened and for leaks. Tell files the agent opened apart from files that only sat in its system prompt, and flag any read across conditions, such as git history, sibling branches, or other runs.
5. Grade blinded diffs and built artifacts only, after stripping branch names, commit SHAs, and agent notes. Score with the automated probe tests plus a judge from another vendor, per the [arena](../arena/SKILL.md) skill's Phase C, and counterbalance the order in pairwise comparisons.

## 4. Report, prune by the rule, and encode failures

1. Report a scorecard for A, B, and C: medians, spread across replicates, probe pass rates, and byte sizes before and after.
2. List every doc and skill that no run opened, every leak or blinding defect found in transcripts or artifacts, and every case where extra text helped or hurt.
3. Delete every doc, rule, or skill that fails the preregistered rule. Never argue for keeping prose that missed the bar.
4. Turn every failure that recurs across replicates into a test, type, or lint, not new prose.
