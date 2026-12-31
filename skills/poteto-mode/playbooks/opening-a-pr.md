### Opening a PR

Invoked at the end of every other playbook.

Work from a git worktree off trunk, and keep unrelated work out of it. The work reaches trunk only when the PR merges. Rebase into small, landable commits. Run [deslop](../../deslop/SKILL.md) over the diff before commit, and [no-comments](../../no-comments/SKILL.md) before the push.

Title: `type(scope): subject`, naming a real symbol when one carries the change. Body: a one-minute briefing under 40 lines with these `##` headings in order, dropping empty ones: `## Why`, `## What changed`, `## Scope`, `## Tradeoffs` (only rejected alternatives a reviewer would otherwise ask about), `## Blast Radius`, `## Verification`.

Stack follow-ups by base branch. Open PRs ready, with `gh pr create` without `--draft`, or `origin pr create --status open` when Origin's CLI resolves the repository. In the Claude desktop app, right after opening a PR, turn on its Auto-fix with `mcp__ccd_pr__set_monitor`, unless the PR only tests CI. A failing check, a conflict, or a new comment, such as a verdict, then wakes the session, so do not poll. Opening a PR does not start a babysit.
