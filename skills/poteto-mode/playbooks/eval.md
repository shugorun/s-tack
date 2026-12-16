### Eval

**You own the experiment design: plan, blind, run, synthesize.** Scale it to the change. Skip a full eval for a mechanical fix, and use only the controls that could change the merge decision.

**Non-negotiables for blinding:**

- No `eval`, `test`, `judge`, `experiment`, `rubric`, `score`, `compare`, `benchmark`, `candidate`, or `arena` in any directory, file, or prompt the candidate sees.
- The candidate prompt looks like an organic user request. State the goal, not the meta.
- No chain-eliciting cues. Don't ask the candidate to list which skills, principles, or files they applied. Ask for design notes generally and grade chain-following from code shape, not self-report.
- Sanitize directory and slug names. Use project-shaped names a user might pick.
- Don't tell the candidate other candidates exist.
- The judge can know it's judging but sees outputs by sanitized label only, never by model name.
- Comparing two variants: one judge scores both sets in a single pass on one scale, blind to which set each output came from. For pairwise judging, swap the A/B order between two passes to cancel position bias, count an order flip as a tie, and check whether the winners are simply longer.

**Steps:**

1. **Frame and preregister.** Before running, freeze the variants, tasks, grading checks, exclusion rule, and promote threshold. Run the variant against an unmodified control arm on the same `(task, model)` cells. Add a negative-control task when the edit could over-trigger or bloat unrelated work. For a multi-part edit, run an ablation, a minimal subset or leave-one-out, so dead clauses don't ride along. Write deterministic behavioral checks first, and a 3-6 criterion rubric only for what a judge must score subjectively. Hold both back from candidates.
2. **Set up sanitized environments.** Per-candidate working dir with the variant in place. Plant any context an organic task would have: a project skeleton, the skills the candidate would naturally read.
3. **Author organic prompts.** What a user would type, with no leak of what's being measured. Pilot the baseline once to rule out ceiling and floor effects before scaling up.
4. **Spawn N parallel candidates** on different models per the [arena](../../arena/SKILL.md) skill's Phase B, each in its own sanitized dir, with the same prompt per `(task, model)` cell. When chance could flip the verdict, run at least 2 trials per cell, report the spread or `pass^k`, and call a gap inside the noise inconclusive. Pick each candidate's reasoning level per poteto-mode's [Subagents](../SKILL.md#subagents) section. An agent that only dispatches, polls, or packs results runs on `opus` at `medium` effort.
5. **Grade deterministically first.** Then, unless those checks decide the outcome, spawn one blinded judge from a vendor other than yours, per the [arena](../../arena/SKILL.md) skill's Phase C. It sees outputs by sanitized label and the subjective rubric only, never a model name.
6. **Verify adherence and zero contamination from transcripts, not self-report.** Read only this workspace's transcripts, in `~/.claude/projects/<slug>/`, where `<slug>` is the workspace path with every character other than an ASCII letter or digit changed to `-`. A subagent candidate's transcript is in the current session's `subagents/` folder there. A Codex candidate's is the file under `~/.codex/sessions/` whose first line gives the seat's folder as `cwd`. Never glob across `~/.claude/projects/`, because the other folders hold private chats from unrelated projects. Confirm the treatment arm opened the variant and the control arm never read sibling variants, git history, or other runs. Grade chain-following from the files really read plus output shape. When runs drop out or don't adhere, report intention-to-treat totals over every assigned run before any per-protocol slice.
7. **Read every candidate output yourself** end to end and compare it with the judge's verdict. Disagreement means a model is biased or the rubric is ambiguous. When the output is prose or judgment a human reads, include blinded baseline-vs-variant pairs so the operator can judge quality directly. Synthesize.

**Reply:** variant under test, checks and rubric, per-candidate notes, the judge's verdict if one ran, blinded pairs when prose or judgment matters, your synthesis, and whether to promote, trim, or reject the variant.
