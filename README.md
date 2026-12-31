# s-tack

s-tack is my Claude Code harness for Windows, forked from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (poteto), MIT. I rework it step by step, learning how each part works as I fit it to my setup. [NOTICE.md](./NOTICE.md) records where it came from and what changed.

- Requires: Windows, Git for Windows (Git Bash), Node.js, GitHub CLI
- Optional: the Codex CLI, for the review seat from a second vendor
- Status: the skills keep pstack's workflows but name Claude Code's tools and paths. Cursor-only features are being replaced one at a time ([#33](https://github.com/shugorun/s-tack/issues/33)).

## Install (Claude Code)

In the terminal:

```text
/plugin marketplace add shugorun/s-tack
/plugin install s-tack@s-tack
```

In the Claude desktop app, open **Settings > Plugins**, click **Add**, add the GitHub repository `shugorun/s-tack` as a marketplace, then install **s-tack** from it.

Commands take an `s-tack:` prefix, such as `/s-tack:poteto-mode`.

s-tack's hooks run on [Node](https://nodejs.org/en/download) 24 or later.

s-tack sets no version, so every pushed commit is a new one. To update, run `claude plugin update s-tack@s-tack`.

## Where it comes from

pstack is poteto's set of skills for shipping less code of higher quality with agents. Its bet is to go deep before going fast: once one agent can be trusted to write code it can verify, you can run many in parallel, and models from different vendors catch different bugs. s-tack keeps that bet and pstack's workflows, and names Claude Code's tools, paths, and models in place of Cursor's.

## Get started

1. Run [`/s-tack:setup-pstack`](./skills/setup-pstack/SKILL.md), pick a reasoning budget, and choose your models. It writes them to `~/.claude/rules/pstack-models.md`.
2. Start any task that needs rigor with [`/s-tack:poteto-mode`](./skills/poteto-mode/SKILL.md).

New here? The [guide](./docs/guide/README.md) walks through a first real task, from setup and prompting through verification and overnight runs. Stuck, or unsure which skill fits? Ask [`/s-tack:poteto-help`](./skills/poteto-help/SKILL.md).

The other skills are situational, and poteto-mode runs them as its steps need them. Without a rule, code, prose, and judgment run on `opus xhigh`, and no role runs above xhigh. Fable runs outside a review panel only when you name it or after two `opus xhigh` runs of the same brief fail. The default panel is `fable high`, `opus high`, and `codex xhigh`. The Codex seat runs the [Codex CLI](https://github.com/openai/codex) and needs it installed and logged in. Without it, that seat runs on the chat's model, and a step that needs a second vendor, such as arena's judge, is skipped with a note. `/s-tack:setup-pstack` changes any of it.

## Usage

Start a task with `/s-tack:poteto-mode`. It matches your request to one of 22 playbooks, copies the playbook's steps into the session's task list, and runs the other skills as the steps need them. Its replies lead with what changes for you and give each claim its evidence or a label.

The mode stays on for the rest of the chat, and each reply starts with a line that says where the run is, such as `poteto-mode: Feature, step 5 (verify)`. poteto-mode reminds the agent of it on each message, and after a compaction or a resume s-tack's [hooks](./hooks/hooks.json) hand the agent its decision trail, so it can find the step it was on. The trail is a TSV in your project's `.s-tack/` folder, which git ignores. The hooks also stop a `git push` that sends new code or comments until the trail says that `deslop` covered the code and `no-comments` the comments, or why they were skipped. They stop a push to the default branch too, because work lands through a pull request, unless you say in the chat that it goes straight there. In a chat that never uses the mode, the hooks stay quiet, except for one line when you resume or fork it in a project that has that folder.

```
/s-tack:poteto-mode this pr has a subtle bug where the scroll drifts every 750ms even when idle.
repro first, then fix and verify.
```

```
/s-tack:poteto-mode i'm going to bed. land the stack even if ci flakes. i want everything merged
by morning.
```

Claude Code keeps an invoked skill in the conversation, so follow-ups in the same chat stay under poteto-mode. In a new chat, type it again. For a long unattended run, say what done means and "/loop until done". The agent starts Claude Code's `loop` skill itself and keeps waking until the checks pass, as long as Claude Code stays open. [`skills/poteto-mode/SKILL.md`](./skills/poteto-mode/SKILL.md) holds the full rules.

<details>
<summary>The 22 playbooks</summary>

| Playbook | For |
|---|---|
| [Investigation](./skills/poteto-mode/playbooks/investigation.md) | A read-only question: how does X work, why was Y built this way, are we sure. |
| [Bug fix](./skills/poteto-mode/playbooks/bug-fix.md) | Reproduce a defect, find its root cause, and fix it with runtime evidence. |
| [Perf issue](./skills/poteto-mode/playbooks/perf-issue.md) | Trace a measured slowness and improve it against a baseline. |
| [Hillclimb](./skills/poteto-mode/playbooks/hillclimb.md) | Improve one metric toward a target, one hypothesis at a time, with before and after measurements and one commit per accepted win. |
| [Runtime forensics](./skills/poteto-mode/playbooks/runtime-forensics.md) | Diagnose a live symptom, such as a leak, an idle CPU spin, or a glitch, from instrumentation. |
| [Trace forensics](./skills/poteto-mode/playbooks/trace-forensics.md) | Diagnose a captured profile: a cpuprofile, a trace, a spindump, or a heap snapshot. |
| [Feature](./skills/poteto-mode/playbooks/feature.md) | New or changed behavior, built from a named data shape. |
| [Refactoring](./skills/poteto-mode/playbooks/refactoring.md) | A change to structure that keeps behavior the same. |
| [Prototype](./skills/poteto-mode/playbooks/prototype.md) | A throwaway sketch that settles a design or behavior choice cheaply, or settles an open question by observing it. |
| [Visual parity](./skills/poteto-mode/playbooks/visual-parity.md) | Make two UI implementations match pixel for pixel. |
| [Authoring a skill](./skills/poteto-mode/playbooks/authoring-a-skill.md) | Write or edit a `SKILL.md`. |
| [Eval](./skills/poteto-mode/playbooks/eval.md) | Test, blinded, how a skill or prompt change affects agent behavior. |
| [Babysit](./skills/poteto-mode/playbooks/babysit.md) | Drive a PR or a stack to merge-ready: conflicts, review threads, CI. |
| [Shipping](./skills/poteto-mode/playbooks/shipping.md) | Verify a green stack independently, then land the verified run from the bottom up. |
| [Autonomous run](./skills/poteto-mode/playbooks/autonomous-run.md) | Drive a long task to done without stopping. |
| [Autopilot-full](./skills/poteto-mode/playbooks/autopilot-full.md) | Run independent PRs to merged, one owner per PR. A swarm verifies each code-ready head, and every later change to the patch gets a fresh check. |
| [Autopilot-stack](./skills/poteto-mode/playbooks/autopilot-stack.md) | Autopilot-full without the merge: build and verify PRs for you to review and land, stacking a PR only on one it builds on. |
| [Session pickup](./skills/poteto-mode/playbooks/session-pickup.md) | Resume or take over another agent's work in progress. |
| [Pause safely](./skills/poteto-mode/playbooks/pause-safely.md) | Suspend work in progress cleanly so it can resume later. |
| [Multi-phase plan](./skills/poteto-mode/playbooks/multi-phase-plan.md) | Work that spans phases or stacked PRs. |
| [Worktree cleanup](./skills/poteto-mode/playbooks/worktree-cleanup.md) | Reclaim disk by pruning merged or abandoned worktrees and stale iOS simulators, with safety checks. |
| [Opening a PR](./skills/poteto-mode/playbooks/opening-a-pr.md) | Open a ready PR from small ordered commits, with a Conventional Commits title and a briefing-style body. Every other playbook ends here. |

</details>

## Skills

poteto-mode runs most of these when a step needs them: `why`, `architect`, `arena`, `swarm`, `interrogate`, `deslop`, `unslop`, `no-comments`, `technical-writing`, `tdd`, and the principles. The table is for when you want one directly. Type each with the `s-tack:` prefix.

```
/s-tack:how do we cancel runs? do we have an n+1 when we look up every run to cancel?
```

```
/s-tack:interrogate review this pr.
```

<details>
<summary>All skills</summary>

| Skill | Use it when |
|---|---|
| [`poteto-mode`](./skills/poteto-mode/SKILL.md) | Any task that is not trivial. The default way in. |
| [`poteto-help`](./skills/poteto-help/SKILL.md) | You're new, or unsure which skill, playbook, or principle fits. It finds out what you're trying to do, answers that part, and hands you a prompt to type. Runs only when you type it. |
| [`in-your-own-words`](./skills/in-your-own-words/SKILL.md) | You want the agent to play back your goal and the problem before it starts. Runs only when you type it. |
| [`sharpen`](./skills/sharpen/SKILL.md) | You want a prompt made deeper, not bigger, before you send it: what a top professional would do that you didn't ask for, the raw material they'd start from, their methods and tools, and an outside check that the result is right. It hands back the rewritten prompt, which asks the agent to prototype any choice an experiment can settle and leaves product and preference choices to you. It doesn't do the task. Runs only when you type it. |
| [`reframe`](./skills/reframe/SKILL.md) | You can't name what you're building, so you can't ask an agent for it clearly. It starts from your files and your own words. If they could describe more than one problem, it lists the two or three it could be, with the sign that tells each apart, and picks the likeliest. Then it gives 8 to 12 expert terms ranked by how much they'd change what you build, each tied to the part of your description it names and to a real project whose link it checked. It borrows terms from 2 or 3 neighboring fields that solved the same problem under other names, says where each analogy breaks, and rewrites your description with the new words. Runs only when you type it. |
| [`how`](./skills/how/SKILL.md) | You want a walkthrough of how a subsystem works. |
| [`why`](./skills/why/SKILL.md) | You want to know why something was built this way. It answers from the record, not the code: the commits and PR discussions that introduced it and each later change, and other sources when that trail is thin. It cites what the authors wrote, marks its own inferences, and says what the record does not answer. |
| [`recall`](./skills/recall/SKILL.md) | You're starting or resuming work and want your recent context on a topic rebuilt from your chat history and the shared record, as a short current-state brief. |
| [`ketchup`](./skills/ketchup/SKILL.md) | You want what changed in this chat since your last message, in plain words and small visuals, with every item waiting on you listed and decidable from the reply alone, even when that makes the reply long. |
| [`ketchup-video`](./skills/ketchup-video/SKILL.md) | You want the `ketchup` catch-up as a short subtitled video of slides, with the calls waiting on you as text under it. |
| [`blast-radius`](./skills/blast-radius/SKILL.md) | You have a small-looking change and want to know what else it could break, with the one fact that makes it safe proven by running code, not asserted. |
| [`architect`](./skills/architect/SKILL.md) | You're about to write code that crosses a function boundary and want the caller's usage, the types, and the module shape settled first. |
| [`arena`](./skills/arena/SKILL.md) | You want several parallel attempts at the same thing, then the best parts of each. |
| [`swarm`](./skills/swarm/SKILL.md) | You want parallel workers across different slices, or racing each other, then one combined report. |
| [`interrogate`](./skills/interrogate/SKILL.md) | You have a diff and want different models to try to break it, keeping only the findings a run proves. |
| [`automate-me`](./skills/automate-me/SKILL.md) | You want your own `-mode` skill, drafted from how you've actually worked. |
| [`make-bot-ui`](./skills/make-bot-ui/SKILL.md) | You want a page whose buttons wake a Grok Bot over a webhook, with the sender-key handoff and Tailscale. Claude Code has no webhook routines, so there it skips the routine's steps and leaves placeholders. |
| [`setup-pstack`](./skills/setup-pstack/SKILL.md) | You want to pick which models each role uses. It detects your models and writes the rule. |
| [`reflect`](./skills/reflect/SKILL.md) | A long task landed and you want its recipe captured as a skill edit. |
| [`correct`](./skills/correct/SKILL.md) | You keep correcting agents for the same mistakes. It mines your history for mistake classes, fixes each at the highest level that works (architecture, then types, lint, and CI, then tests, with docs last), and keeps a table that pairs each rule with what enforces it. |
| [`no-prose`](./skills/no-prose/SKILL.md) | You want to cut bloat from agent-facing Markdown. It inventories docs, rules, and skills, replaces claims that code, types, lints, or tests can enforce, deletes dead prose, and drops surviving text that fails blinded ablation. |
| [`teach`](./skills/teach/SKILL.md) | You want to understand a change or subsystem, not just read a summary. It follows `how` and `why` and weaves one plain explanation, built up diagram by diagram. |
| [`tdd`](./skills/tdd/SKILL.md) | You're fixing a bug that has a cheap local test path: the failing test first, then the fix. |
| [`benchmark-checklist`](./skills/benchmark-checklist/SKILL.md) | You ran a benchmark or measured a speedup or regression. It vets the number (limiter, tuning, errors, repeat runs, end-to-end relevance) before you report it or act on it. |
| [`deslop`](./skills/deslop/SKILL.md) | You want AI slop out of the code in your diff: needless comments, unusual defensive checks, casts to `any`, deep nesting. From Cursor's `cursor-team-kit`. |
| [`no-comments`](./skills/no-comments/SKILL.md) | You want comments stripped before review. It spawns Comment Sicko, fixes the findings it accepts, and offers ways to encode the constraints the comments claimed. |
| [`typescript-best-practices`](./skills/typescript-best-practices/SKILL.md) | You're reading or editing TypeScript. It grounds the type-system-discipline principle in syntax. |
| [`figure-it-out`](./skills/figure-it-out/SKILL.md) | No playbook fits. It designs a rigorous playbook for the task that you can audit. |
| [`show-me-your-work`](./skills/show-me-your-work/SKILL.md) | You want a decision trail to review. It logs decisions to a TSV you can commit. |
| [`create-verification-skill`](./skills/create-verification-skill/SKILL.md) | Your project has no scripted way to prove app behavior. It generates a project-local verify skill with a feature map, for any language or platform. |
| [`maintain-verification-skill`](./skills/maintain-verification-skill/SKILL.md) | Your verify skill's feature map has drifted from the app. One wave of source reads and one live pass, then at most one PR of proven corrections. |
| [`create-formal-verification-skill`](./skills/create-formal-verification-skill/SKILL.md) | Tests can't reach the case that breaks a race, a retry, a state machine, a parser, or unsafe code. It verifies one property with the tool that fits and generates a project-local skill that rechecks it on every change. |
| [`maintain-formal-verification-skill`](./skills/maintain-formal-verification-skill/SKILL.md) | Code your formal verification covers has changed since it was last checked. It updates the model, harness, or properties to match the code, reruns them, and says whether each failure is drift in the verification or a bug in the code. |
| [`statechart`](./skills/statechart/SKILL.md) | Someone who owns the behavior or the proof needs to see it, not read a spec. It checks a TLA+ model or a Lean 4 proof, draws it as Mermaid, marks each rule break or unproven gap, and gives the shortest path to each. |
| [`unslop`](./skills/unslop/SKILL.md) | You're cleaning up writing. It removes AI tells. |
| [`bro`](./skills/bro/SKILL.md) | You want the last message restated in plain language, with no jargon. |
| [`technical-writing`](./skills/technical-writing/SKILL.md) | You're writing docs, RFCs, READMEs, PR descriptions, or commit messages. A layered standard: Diátaxis, Google's developer style, Simplified Technical English, and Global English. |

</details>

<details>
<summary>More examples</summary>

```
bug fix:           /s-tack:poteto-mode this pr has a subtle bug where the scroll drifts every 750ms
                   even when idle. repro first, then fix and verify.
perf:              /s-tack:poteto-mode a big list takes a second or two to load even though we
                   virtualize. run a cpu trace and tell me why.
feature:           /s-tack:poteto-mode build a small feature behind a feature flag. verify it really
                   works.
prototype:         /s-tack:poteto-mode build two prototypes of the markdown renderer so we can
                   compare. spawn an agent for each.
multi-phase:       /s-tack:poteto-mode open source these skills as a plugin. nothing internal leaks,
                   work in a temp dir, show me the dependency graph first.
overnight run:     /s-tack:poteto-mode i'm going to bed. land the stack even if ci flakes. i want
                   everything merged by morning.
babysit:           /s-tack:poteto-mode check on pr 123. anything outstanding?
visual parity:     /s-tack:poteto-mode the row spacing is too tall when this flag is on. the second
                   image is correct. repro and fix until it matches.
figure it out:     /s-tack:poteto-mode i'm stepping away. migrate every caller from the synchronous
                   store to the new async one, keeping behavior identical. i want to trust it was
                   done right when i'm back.
how:               /s-tack:how do we cancel runs? do we have an n+1 when we look up every run to
                   cancel?
why:               /s-tack:why is this feature flag not on yet?
architect:         design this instrumentation to be high signal with no false positives.
                   /s-tack:architect this first.
arena:             /s-tack:arena take my prompt to the arena verbatim. i want to compare their
                   proposals with yours.
swarm:             /s-tack:swarm check every package under packages/ against its check.sh. one
                   worker per package. one report.
interrogate:       /s-tack:interrogate review this pr.
tdd:               /s-tack:tdd implement
unslop:            can we unslop and tighten the new changes?
reflect:           /s-tack:reflect that took too long. capture what we learned so the next run
                   doesn't repeat it.
correct:           /s-tack:correct
no-prose:          /s-tack:no-prose
show-me-your-work: /s-tack:show-me-your-work keep a decision trail i can review when i'm back.
automate-me:       /s-tack:automate-me
help:              /s-tack:poteto-help which skill should i use to review this branch?
```

</details>

## Subagents

[`s-tack:poteto-agent`](./agents/poteto-agent.md) wraps the delegates a poteto-mode run spawns. It reads poteto-mode in full, including its principles index, before any work, and a `general-purpose` agent in its place skips that read and drifts. Don't spawn it to run the playbook itself, because the chat that receives `/s-tack:poteto-mode` does that.

[`s-tack:comment-sicko`](./agents/comment-sicko.md) deletes the comments in the scope it's given and condemns the workaround code they excuse. Run it through [`/s-tack:no-comments`](./skills/no-comments/SKILL.md), not directly.

## Principles

Twenty-four short skills, one principle each. poteto-mode indexes them inline and reads that index at the start of a task. The standalone files let other skills name a principle and let the index point at the full rule.

<details>
<summary>All 24 principles</summary>

| Principle | Group | Rule |
|---|---|---|
| [laziness-protocol](./skills/principle-laziness-protocol/SKILL.md) | core | Bias toward deletion and the smallest change that solves the problem. |
| [foundational-thinking](./skills/principle-foundational-thinking/SKILL.md) | core | Apply before writing logic: choosing core types and data structures, sequencing scaffold-vs-feature work, asking what concurrent actors share. Get the data structures right so downstream code becomes obvious. |
| [redesign-from-first-principles](./skills/principle-redesign-from-first-principles/SKILL.md) | core | Redesign as if the requirement had been a foundational assumption from day one, instead of bolting it on. |
| [attack-the-premise](./skills/principle-attack-the-premise/SKILL.md) | core | Apply when two or more fixes that share one premise have failed the same gate. Write the premise down and test it directly before you write another fix that assumes it. |
| [subtract-before-you-add](./skills/principle-subtract-before-you-add/SKILL.md) | core | Remove dead weight, redundant validators, and stub references first, then build on the simpler base. |
| [minimize-reader-load](./skills/principle-minimize-reader-load/SKILL.md) | core | Count layers between question and answer, and hidden state in the reader's head; collapse one-caller wrappers and shrink mutable scope. |
| [outcome-oriented-execution](./skills/principle-outcome-oriented-execution/SKILL.md) | core | Apply during planned rewrites and migrations with explicit phase boundaries. Converge on the target architecture; don't preserve smooth intermediate states with throwaway compatibility code. |
| [experience-first](./skills/principle-experience-first/SKILL.md) | core | Choose user delight over implementation convenience; ship fewer polished features over more rough ones. |
| [exhaust-the-design-space](./skills/principle-exhaust-the-design-space/SKILL.md) | core | Build 2-3 competing prototypes and compare side by side before committing. |
| [build-the-lever](./skills/principle-build-the-lever/SKILL.md) | core | Apply to any non-trivial work, not just bulk work: edits, migrations, analyses, checks. Build the tool that does it or proves it (codemod, script, generator, or a skill your subagents follow) instead of working by hand. The tool is the artifact a reviewer can rerun. |
| [model-the-domain](./skills/principle-model-the-domain/SKILL.md) | architecture | Encode the domain in a structure instead of scattered conditionals. |
| [boundary-discipline](./skills/principle-boundary-discipline/SKILL.md) | architecture | Concentrate guards at system boundaries (CLI, config, network, external APIs); trust internal types and keep business logic in pure functions. |
| [type-system-discipline](./skills/principle-type-system-discipline/SKILL.md) | architecture | Make illegal states unrepresentable, brand semantic primitives, parse external data at boundaries, exhaust variants, derive from authoritative schemas. |
| [make-operations-idempotent](./skills/principle-make-operations-idempotent/SKILL.md) | architecture | Converge to the same end state regardless of partial prior runs. |
| [migrate-callers-then-delete-legacy-apis](./skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) | architecture | Migrate callers and delete the old API in the same wave instead of preserving compatibility layers. |
| [separate-before-serializing-shared-state](./skills/principle-separate-before-serializing-shared-state/SKILL.md) | architecture | Eliminate the sharing first; serialize structurally only when one shared writer is a real invariant. |
| [prove-it-works](./skills/principle-prove-it-works/SKILL.md) | verification | Apply after completing a task, before declaring done. Verify against the real artifact (run the feature, read the actual value, inspect the diff), not a proxy, self-report, or 'it compiles.'. |
| [fix-root-causes](./skills/principle-fix-root-causes/SKILL.md) | verification | Trace each symptom back to the first place the system went wrong and fix it there. A guard is a fix only when the state it handles is legitimate. |
| [sequence-verifiable-units](./skills/principle-sequence-verifiable-units/SKILL.md) | verification | Apply to multi-step work (sweeps, migrations, runs of similar edits) and to how you stack commits and PRs. Break work into small units that each end in a verifiable state, check each before the next, and order delivery so the sequence proves itself to a reviewer. |
| [test-behavior-not-implementation](./skills/principle-test-behavior-not-implementation/SKILL.md) | verification | Apply when you write, change, or keep a test. Assert what the code's users can observe, so the test fails when that behavior breaks and keeps passing when only the internals change. |
| [explain-the-number](./skills/principle-explain-the-number/SKILL.md) | verification | Apply before you trust, report, or act on a number you measured: a speedup, a regression, a throughput, a latency, or an eval result. Find what limits it, and rule out that it measured something other than the work you think. |
| [guard-the-context-window](./skills/principle-guard-the-context-window/SKILL.md) | delegation | Route bulk to subagents; keep summaries in the main thread, not raw payloads. |
| [never-block-on-the-human](./skills/principle-never-block-on-the-human/SKILL.md) | delegation | Proceed, present the result, let the human course-correct after the fact; reserve confirmation for irreversible actions. |
| [encode-lessons-in-structure](./skills/principle-encode-lessons-in-structure/SKILL.md) | meta | Encode the rule as a lint, metadata flag, runtime check, or script instead of more text. |

</details>

## Not included

- `control-ui` and `control-cli` ship in Cursor's `cursor-team-kit` plugin, which poteto-mode names but s-tack does not bundle yet. [#22](https://github.com/shugorun/s-tack/issues/22) ports them under their MIT license, as it did `deslop`.
- Upstream's benny automation pack, which triages Slack bug reports and reproduces them, is left out, because it runs on Cursor Automations ([#31](https://github.com/shugorun/s-tack/issues/31)).
- There is no planning skill. Upstream's view is that the best spec is code. When you want a plan, the [Multi-phase plan playbook](./skills/poteto-mode/playbooks/multi-phase-plan.md) writes one.

## Make it yours

poteto-mode is poteto's style, and you may want your own. [`/s-tack:automate-me`](./skills/automate-me/SKILL.md) mines your recent transcripts, drafts a `<your-name>-mode` skill from how you've actually worked, and routes through s-tack underneath, so you keep s-tack as the base and get your own routing skill beside poteto-mode.

Models are yours to pick too. [`/s-tack:setup-pstack`](./skills/setup-pstack/SKILL.md) detects the models you can use and writes `~/.claude/rules/pstack-models.md`, which maps each role, such as code, judgment, and the review panels, to a model. Every skill reads it and falls back to its defaults for a role the rule leaves out.

When a default changes, a rule written before the change still pins the old default until you run `/s-tack:setup-pstack` again. That run replaces the old defaults it recognizes and keeps any other role whose model differs from the default. To drop a pin it does not recognize, delete that role's line or the file first.

## Keeping up with upstream

The Synced through line in [NOTICE.md](./NOTICE.md) names the last upstream pstack commit that s-tack has ported. Every Monday a workflow lists the newer upstream commits in an issue, and the [porting guide](./docs/harness/claude-code.md) says how to bring each one over in s-tack's words.

## License

MIT. [LICENSE](./LICENSE) keeps the original copyright notice, and [NOTICE.md](./NOTICE.md) lists what s-tack changed.
