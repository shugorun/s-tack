# pstack in Claude Code

pstack skills use Cursor names. In Claude Code, read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/`. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

## Tools

| Cursor | Claude Code |
| --- | --- |
| `Task` | `Agent` |
| `AskQuestion` | `AskUserQuestion`. In `-p` mode it is absent, so ask in plain text. |
| Open a todolist, or copy steps into the todolist tool | Use `TodoWrite` if the session offers it. Otherwise keep the list in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | `Read` `<pstack>/skills/<name>/SKILL.md` and follow it. The `Skill` tool refuses most pstack skills. When you tell the user to type it, write `/s-tack:<name>`. |
| `Grep`, `Glob` | `Bash` with `rg` when the session has no `Grep` or `Glob`. |

## Subagent fields

| Cursor | Claude Code |
| --- | --- |
| `subagent_type: generalPurpose` | `subagent_type: "general-purpose"` |
| `poteto-agent`, `comment-sicko` | `s-tack:poteto-agent`, `s-tack:comment-sicko` |
| The `model:` line in `poteto-agent`'s file | It holds a Cursor slug. Pass `model` and `effort` on every `Agent` call that spawns `s-tack:poteto-agent`, mapped with the Models table, so that slug never reaches the API. |
| `readonly: true` | `subagent_type: "Explore"`. It keeps `Bash`, so the brief also says "do not edit files", and you check `git status` afterward. |
| `readonly: false` | `general-purpose`. It keeps the session's MCP servers. |
| `environment: "cloud"` | `isolation: "worktree"`. Name the branch or commit the worker checks out. |
| `environment: "local"` | Omit. |
| `cloud_base_branch: <b>` | Tell the worker to check out `<b>` first. |
| `run_in_background: true` | Omit. Subagents run in the background by default and notify you when they finish. |
| `resume` | Spawn a new agent and paste the earlier result into its brief. |
| `file_attachments` | List the paths in the brief. |

## Models

| Cursor | Claude Code |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | `model: "opus"` and `effort: "xhigh"`. `model` takes only `opus`, `sonnet`, `haiku`, `fable`. Drop `-fast`. |
| A `gemini-*` slug | `codex <effort>` with the slug's effort. See Codex seats. |
| Another non-Claude slug | Omit `model` so the agent runs on the session model, and say so. |
| `auto` or `inherit-parent` | Omit `model`. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | `~/.claude/rules/pstack-models.md`. Claude Code loads it into every new session, so its role lines are already in context. If they are not, read the file. If the file or the role's line is missing, use the skill's default slug. |
| A role value `<model> <effort>`, such as `opus high` | `model: "opus"` and `effort: "high"`. |
| A role value `codex <effort>`, such as `codex high` | A Codex seat. See Codex seats. |

## Codex seats

A Codex seat runs the Codex CLI in place of an `Agent`. Codex is another vendor than Claude, so it passes every vendor check, such as the arena judge's, and fills any step that asks for another vendor's model. It is the only model from another vendor here, so arena's judge is a Codex seat, or there is none when Codex is not ready. A judge that is not a runner's model therefore needs every Codex seat off the `arena runners` line, both `codex` entries and `gemini-*` slugs. While one stays, the judge shares that runner's model, and arena's Phase D counts its vote for that runner's candidate as weak evidence. Codex is ready when `codex login status` exits 0 and, on Windows, `~/.codex/config.toml` sets `sandbox` under `[windows]`. Without that line Codex runs every seat read-only, even with `-s workspace-write`. When Codex is not ready, run the seat as `inherit-parent` and say so.

Spawn each seat with one `Bash` call and `run_in_background: true`, in the same message as the other seats:

```bash
codex exec -C <dir> -s <sandbox> --skip-git-repo-check -c model_reasoning_effort=<effort> -o <dir>.md - <<'BRIEF'
<the seat's whole brief>
BRIEF
```

- `<dir>` is an absolute path to the seat's worktree or output folder, outside the system temp folder, because a writing seat can write anywhere in it. Make it yourself, with `git worktree add` for a worktree, since only `Agent` makes one for you.
- `<sandbox>` is `read-only` for a readonly role and `workspace-write` otherwise. `workspace-write` writes only `<dir>` and the system temp folder, with no network.
- On Windows the seat runs as a separate sandbox user, which cannot run a tool installed for one user only, such as a per-user Git. Put what the seat must see, such as the scope's diff, in the brief.
- When the call finishes, `<dir>.md` holds the seat's final message. A nonzero exit or an empty file is a dropout.

## setup-pstack

Claude Code loads every `.md` file in `~/.claude/rules/` into each new session, so `setup-pstack` writes its rule there. Follow its steps with these changes:

- Detect. The detected models are the `model` values that the `Agent` tool schema lists, each with an effort from its `effort` values. Write a real model as `<model> <effort>`, such as `opus xhigh`. The effort is the last token, so the budget step works as written. When Codex is ready, as Codex seats defines it, `codex low` through `codex xhigh` are detected too. When it is logged in but its Windows sandbox is not set up, tell the user to set it up with the Codex Windows docs, <https://developers.openai.com/codex/windows>.
- Defaults. Map each default slug with the rows above: `claude-opus-5-5-xhigh-fast` is `opus xhigh`, `claude-opus-5-5-high-fast` is `opus high`, `claude-fable-5-2-high` is `fable high`, and `gemini-4-neon-xhigh` is `codex xhigh`, or `inherit-parent` when Codex is not detected. A `codex` entry follows the rules for the Gemini 4 Neon entry it replaces, so `medium` writes `codex high`.
- Write. Write `~/.claude/rules/pstack-models.md` with no frontmatter, then the comment lines, the `# budget` line, and one line per role from step 5. Overwrite the whole file. Never put the role lines in `CLAUDE.md` or `AGENTS.md`.

## Paths

| Cursor | Claude Code |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.claude/skills/`, `~/.claude/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.claude/plugins/`, `.claude-plugin/plugin.json` |
| `.cursor/rules/*.mdc`, always-applied rules | `CLAUDE.md`, or `AGENTS.md` when no `CLAUDE.md` exists. Claude Code never reads `.mdc` files. The model rule is the exception. See Models. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when that file exists. The plugin ships the skills, `docs/guide/`, and `README.md`. Read the local copy and never fetch it. Give the user the URL when they need a link. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `~/.claude/projects/<slug>/<session>.jsonl`. The slug is the workspace path with each `/` and `.` changed to `-`, so `/Users/you/proj` is `-Users-you-proj`. The newest `.jsonl` directly in that folder is the current session. Its `<session>/subagents/` folder holds subagent transcripts. Read only this workspace's folder. |

## Cursor-only features

Claude Code has no Cursor Automations, Bugbot, Cursor cloud agents, or built-in PR tool. When a step needs one, put one line in your reply, `Skipped in Claude Code: <step>. <reason>.`, then go on to the next step. Do not stop, ask, or retry. When a later step needs what the skipped step made, such as a URL or a key, leave a placeholder and name it in the line.

| Cursor | Claude Code |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Bugbot comments on a GitHub PR are ordinary review threads, so triage them with the forge command that the step gives. Skip a step that starts, waits for, or configures Bugbot when the PR has no Bugbot check or comment. |
| Cursor cloud agents | `environment: "cloud"` maps to a worktree, as in Subagent fields. Skip a step that needs the cloud agent itself, such as its dashboard status or its own machine. |
| Shipping's verifier, a Cursor cloud agent that posts a verdict on the PR | When `main` has `.github/workflows/agent-verify.yml`, that workflow is the verifier for a PR into `main` from a branch in the same repository that is not a draft, so spawn none. Its verdict is the `s-tack/verify` status on the PR's head, where `success` means `PASS` or `PASS+NOTES`, and the comment that names that head. For any other PR, such as a draft, a fork's PR, or a PR onto a parent branch, the verifier is a subagent in a worktree, as in Subagent fields. Neither is a skip, so write no line. |
| Merging in Shipping or Autopilot-full, including arming `--auto` | For a PR that `agent-verify` verifies, as in the row above, merge only once `s-tack/verify` on the PR's current head is `success`. Wait with `gh pr checks <pr> --watch`, then read the status for that exact head with `gh api repos/<owner>/<repo>/commits/<head>/statuses --jq 'map(select(.context == "s-tack/verify"))[0].state'`. The status appears only after the verifier finishes. An empty result means the head has no status yet. Then find the head's verifier run with `gh run list --workflow agent-verify.yml --commit <head>`. Watch a run in progress with `gh run watch <run-id>`, then read the status again. When no run is in progress, stop and report that the head has no verdict. A PR retargeted onto `main` with `gh pr edit --base` gets no run from the base change itself, because the workflow runs only when a PR is opened, pushed to, reopened, or marked ready. Its next push starts one. Merge with `gh pr merge <pr> --squash --match-head-commit <head>`. Do not arm `--auto`, because auto-merge waits only for required checks, and `s-tack/verify` is not one. In Autopilot-full, this comes on top of the swarm's verdict, not in place of it. This is not a skip, so write no line. |
| Acting on an `agent-verify` verdict | On `FAIL`, fix, push, and wait for the next verdict. On `PASS+NOTES`, fix the notes that are correct and inside this PR, push once, and merge on the next `PASS` or `PASS+NOTES` without fixing again, because the verifier almost always leaves notes. A PR gets one notes round in all: fixing a later `FAIL` does not open another. When no note qualifies, merge the current head. On `PASS`, merge. Name the notes you left in your reply. None of these steps needs the user's go-ahead, though in Autopilot-full the operator's gates in step 1 still come first. This is not a skip, so write no line. |
| A built-in PR tool | Use the forge command that the step gives, such as `gh pr create`. That is not a skip, so write no line. In the Claude desktop app, right after you open a PR, turn on the app's Auto-fix for it with `mcp__ccd_pr__set_monitor`, unless the PR exists only to test CI. A failing check, a conflict, or a new comment, such as a verdict, then wakes the session, so you do not poll. |
