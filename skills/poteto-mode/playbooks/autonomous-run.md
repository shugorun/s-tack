### Autonomous run

**You own the exit condition. Define done, then drive to it without stopping.**

1. State the exit condition as a checkable predicate before the first iteration (tests green, repro fixed, all N PRs merged, pixel-diff zero).
2. Keep the run alive with Claude Code's `loop` skill. Start it yourself with no interval, so it paces itself, and name the predicate and this file's absolute path in its prompt, because a wake does not reload `/poteto-mode`. End each iteration with a `ScheduleWakeup` call for the next wake, because an iteration that schedules none ends the loop, and stop it with `stop: true` only when the predicate holds. An event to watch (CI, a merge, a ref advancing) gets a background command that exits on the event and wakes you, through `Bash` with `run_in_background`, or `Monitor` for a watch under 30 minutes. The loop's wakes are then a long fallback heartbeat. With no event, time each wake for when the result is worth re-checking. The loop lives in this session and ends when the session closes.
3. Each iteration makes the smallest change the evidence justifies, verifies it against the predicate, commits if it advanced, discards changes that didn't help. Belt-and-suspenders that "might help" gets reverted, not left to ride.
   Sequence the work with [principle-sequence-verifiable-units](../../principle-sequence-verifiable-units/SKILL.md), verifying each unit before the next instead of batching checks at the end.
4. Mid-run discoveries that support the goal are yours. Address broken skills, related bugs, flaky verifiers, review noise, tooling failures, orphaned follow-ups, and fixable drift yourself via [poteto-mode](../SKILL.md). Put out-of-band fixes in their own PR. Do not park reversible work for the human or use `AskUserQuestion`. Surface only irreversible actions, genuine product or preference calls no experiment can settle, or a real dead end. Keep the predicate as the main drive, and return to it after each side fix.
5. Checkpoint every iteration with [show-me-your-work](../../show-me-your-work/SKILL.md), a row for what changed and whether the predicate moved.
6. Stop when the predicate is met. A plateau is not a stop, so keep going and pivot your approach to push past it. Surface a genuine dead end rather than spinning, and never relax the predicate to declare victory.

**Reply:** the exit condition, iterations run, what landed, what was discarded, final predicate state.
