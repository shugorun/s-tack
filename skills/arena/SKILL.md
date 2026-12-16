---
name: arena
description: "Spawn N parallel candidates at the same task, pick a base, graft the strongest parts of the losers into it. Use for /arena, 'arena this', 'throw it in the arena', or when one attempt at a non-trivial artifact would lock in the wrong shape."
disable-model-invocation: true
---

# Arena

Open the session's task list with one entry per phase (Frame, Fan out, Cross-judge, Pick, Graft, Verify) before launching anything.

## Phase A: Frame

Every candidate gets the same prompt, so the prompt is the contract.

1. State the artifact each candidate is producing.
2. Derive the rubric, 3-6 concrete gradeable criteria for what success looks like on *this* task. It is the picker's tool in Phase D. Candidates only see the task.
3. Pick the runners from the `arena runners` line in `~/.claude/rules/pstack-models.md`, by default `fable high`, `opus high`, and `codex xhigh`. A value `<model> <effort>` is an `Agent` with that `model` and `effort`, and a `codex` value is a [Codex seat](#codex-seats). An `auto` or `inherit-parent` entry is the parent model, so leave `model` out and spawn `general-purpose`. A value's model is its family. Fable, Opus, Sonnet, and Haiku are one vendor, Claude. Codex is the only other vendor, so it fills every step that asks for one. If `Agent` rejects a model, drop that seat, keep at least two runners, and say so. Spawn more for multiple design directions, and repeat one model when the work is generation-bound, not judgment-sensitive. Pick each subagent's reasoning level per poteto-mode's [Subagents](../poteto-mode/SKILL.md#subagents) section.
4. Give each candidate its own output location, a git worktree where possible, otherwise its own folder outside the system temp folder, which a Codex seat needs, per [principle-separate-before-serializing-shared-state](../principle-separate-before-serializing-shared-state/SKILL.md).

## Phase B: Fan out

Spawn all N candidates, Codex seats included, in one message, each with the task, the path to the shared grounding, its own output path, and instructions to produce the artifact and a short rationale naming the alternatives it considered and what it rejected.

If a candidate produces no output, proceed with N-1 and note the dropout.

## Phase C: Cross-judge

After all Phase B candidates complete, spawn one judge from the `arena cross-judge pool` line, by default `opus high`, `codex xhigh`. It reads but never edits: a `general-purpose` agent told not to edit files, or a Codex seat with `-s read-only`. A judge tends to favor a candidate its own model wrote, even under a path label, and a model counts as the same at any reasoning level. So the judge is never from the parent's vendor, and among the entries from other vendors, use the first that no runner uses, else the first. An `auto` or `inherit-parent` entry is the parent model. If you do not know the parent's model, apply the same order to every entry and say that the vendor check did not run. If an entry cannot run, try the next in that order. When none can, which includes Codex not being ready under a Claude parent, skip the judge and say so. While you read in Phase D, the judge scores each candidate, by path label, on each rubric criterion and recommends a base.

## Phase D: Pick a base

Read every candidate end to end before picking. Score each against the rubric criterion by criterion, not on holistic feel, and compare with the cross-judge when Phase C ran one. A vote for a candidate whose runner shares the voter's model is weak evidence, the judge's or yours, since you also know which runner wrote which. Agreement on the base confirms the pick. Disagreement means one of you is biased or the rubric was ambiguous, so read both rationales and suspect a weak vote first. When both votes are weak, or yours is weak and no judge ran, no vote decides: pick on the criterion scores, the judge's too when it ran, and quote the lines that earn them. If you do not know your own model, say so and count your vote as not weak.

Pick the base a future maintainer can extend most easily without breaking invariants. When two feel tied, prefer the cleaner boundary or smaller API, per the Laziness Protocol.

## Phase E: Graft

Walk each losing candidate once more for what is worth porting into the base, usually one or two things per candidate, not most of it. Fold each graft in by hand, per [principle-redesign-from-first-principles](../principle-redesign-from-first-principles/SKILL.md), so the result stays coherent under one mental model. Don't paste mechanically.

If the candidates converge on one shape, that is strong agreement. Note it and ship the consensus shape. No graft is needed. If they wildly diverge, Phase A was under-specified. Reframe and re-run rather than averaging the divergence.

## Phase F: Verify

Verify the synthesized artifact like any other output, per [principle-prove-it-works](../principle-prove-it-works/SKILL.md). If verification finds a problem the arena missed, either Phase A was wrong (re-frame and re-run) or a candidate caught it and you missed the graft (go back to Phase E). Don't paper over it.

## Outputs

One synthesized artifact, with a short synthesis note alongside naming the base and why, the cross-judge's verdict or that Phase C skipped the judge, the runners that share a model with the judge or with you, how the pick was made when no vote decided, each graft with its source candidate, what was rejected and why, any convergence or dropouts, and the verification result.

## Codex seats

A `codex <effort>` value runs the Codex CLI in place of an `Agent`. Every seat runs the same Codex model, so a Codex judge shares a model with every Codex runner.

Codex is ready when `codex login status` exits 0 and, on Windows, `~/.codex/config.toml` sets `sandbox` under `[windows]`. Without that, every seat runs read-only even with `-s workspace-write`. When Codex is not ready, run the seat as `inherit-parent`, which never fills a step that asks for another vendor, and say so.

Spawn each seat with one `Bash` call and `run_in_background: true`, in the same message as the other seats:

```bash
codex exec -C <dir> -s <sandbox> --skip-git-repo-check -c model_reasoning_effort=<effort> -o <dir>.md - <<'BRIEF'
<the seat's whole brief>
BRIEF
```

- `<dir>` is an absolute path to the seat's worktree or output folder, outside the system temp folder, because a writing seat can write anywhere in it. Make it yourself, with `git worktree add` for a worktree, since only `Agent` makes one for you.
- `<sandbox>` is `read-only` for a seat that must not edit and `workspace-write` otherwise. `workspace-write` writes only `<dir>` and the system temp folder, with no network.
- On Windows the seat runs as a separate sandbox user, which cannot run a tool installed for one user only, such as a per-user Git. Put what the seat must see, such as the scope's diff, in the brief.
- When the call finishes, `<dir>.md` holds the seat's final message. A nonzero exit or an empty file is a dropout.
