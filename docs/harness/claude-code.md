# Porting upstream pstack to s-tack

s-tack's skills name Claude Code's tools and paths. Upstream pstack names Cursor's. Read this file only when you port an upstream commit. No skill reads it at run time.

## How to port

1. Take the commits that the upstream-watch issue lists, newer than the Synced through line in [NOTICE.md](../../NOTICE.md). Port only their changes under `harness/pstack/claude-code`.
2. Write each change in s-tack's words, with the tables below. Keep every step, check, and verification upstream has, and say it in fewer words where you can.
3. Bring README changes, such as a new skill's row, into s-tack's README in its words.
4. Record in NOTICE.md what you skipped and why, then set Synced through to the newest commit you handled.

## Tools

| Cursor | s-tack |
| --- | --- |
| `Task` | `Agent` |
| `AskQuestion` | `AskUserQuestion`. In `claude -p` it is absent, so ask in plain text. |
| Open a todolist, or copy steps into the todolist tool | The session's task list. |
| Run another pstack skill (`/name`, or "the **name** skill") | A relative link to its `SKILL.md`, which the agent reads and follows. The `Skill` tool refuses s-tack skills that set `disable-model-invocation`. When the user should type it, write `/s-tack:<name>`. |
| `Grep`, `Glob` | Leave them out. |

## Subagents

| Cursor | s-tack |
| --- | --- |
| `subagent_type: generalPurpose` | `subagent_type: "general-purpose"` |
| `poteto-agent`, `comment-sicko` | `s-tack:poteto-agent`, `s-tack:comment-sicko` |
| `readonly: true` | `Explore` to search or explain, `general-purpose` to judge or review. The brief says "do not edit files", and the parent checks `git status` afterward. |
| `readonly: false`, agent mode | `general-purpose`. It keeps the session's MCP servers. |
| `environment: "cloud"` | `isolation: "worktree"`, naming the branch or commit the worker checks out. |
| `environment: "local"` | Leave it out. |
| `cloud_base_branch: <b>` | Tell the worker to check out `<b>` first. |
| `run_in_background: true` on a `Task` | Leave it out. An `Agent` runs in the background and reports when it finishes. |
| `resume` | `SendMessage` to that agent when the session has it. Otherwise a new agent with the earlier result in its brief. |
| `file_attachments` | List the paths in the brief. |

## Models

| Cursor | s-tack |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]` | The role value `<family> <effort>`, spawned with `model: "<family>"` and `effort: "<effort>"`. `-fast` has no counterpart. So `claude-opus-5-5-xhigh-fast` is `opus xhigh`, and `claude-fable-5-2-high` is `fable high`. |
| A `gemini-*` slug | `codex <effort>`, a Codex seat, per [arena's Codex seats](../../skills/arena/SKILL.md#codex-seats). |
| Another non-Claude slug | Leave `model` out, so the agent runs on the session model, and say so. |
| `~/.cursor/rules/pstack-models.mdc` | `~/.claude/rules/pstack-models.md`, with no frontmatter. Claude Code loads it into every session. |

## Paths

| Cursor | s-tack |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.claude/skills/`, `~/.claude/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.claude/plugins/cache/<marketplace>/s-tack/<id>/`, `.claude-plugin/plugin.json` |
| `.cursor/rules/*.mdc`, always-applied rules | `CLAUDE.md`, or `AGENTS.md` when no `CLAUDE.md` exists |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | A relative link to `<path>` in s-tack |
| `~/.cursor/projects/<slug>/agent-transcripts/` | `~/.claude/projects/<slug>/`, where `<slug>` is the workspace path with every character other than an ASCII letter or digit changed to `-`, so `/Users/you/proj` is `-Users-you-proj` and `C:\Users\you\proj` is `C--Users-you-proj`. The newest `.jsonl` there is the current session, and its `<session>/subagents/` folder holds its subagents. Read only this workspace's folder. |

## Cursor-only features

| Cursor | s-tack |
| --- | --- |
| Automations: routines, `update_state`, `api2.cursor.sh` webhooks, routine wakes, `SendToUser` secret requests | Write the step as a skip: the agent puts `Skipped in Claude Code: <step>. <reason>.` in its reply and goes on, leaving a named placeholder for anything a later step needs from it. |
| Bugbot | Bugbot comments are ordinary review threads. A step that starts, waits for, or configures Bugbot is skipped when the PR has no Bugbot check or comment. |
| Cloud agents | A worktree. A step that needs the cloud agent itself, such as its dashboard or its machine, is skipped. |
| Shipping's verifier, merging, and acting on a verdict | The `agent-verify` workflow, as the [Shipping playbook](../../skills/poteto-mode/playbooks/shipping.md) describes. |
| A built-in PR tool | `gh pr create`, as the [Opening a PR playbook](../../skills/poteto-mode/playbooks/opening-a-pr.md) describes. |
| `/loop` | Claude Code's `loop` skill, which the agent starts itself. Its prompt names the playbook's path, because a wake does not reload `/poteto-mode`. A wake on an event is a background command that exits on it, as the [Autonomous run playbook](../../skills/poteto-mode/playbooks/autonomous-run.md) describes. |
| `create-skill` | The `skill-creator` skill from `skill-creator@claude-plugins-official`, as the [Authoring a skill playbook](../../skills/poteto-mode/playbooks/authoring-a-skill.md) describes. |
| Custom Modes | poteto-mode's own reminder on each message, and the hooks in [`hooks/`](../../hooks/hooks.json), which bring the mode back after a compaction, a resume, or a fork. So poteto-mode does not set `disable-model-invocation`. |
| Plan Mode | Claude Code's plan mode. |
| Cursor's babysit skill | Leave the mention out. Claude Code's `/steward` and `/ship` start only when the user types them. |
| `/deslop` from `cursor-team-kit` | s-tack's own [deslop](../../skills/deslop/SKILL.md), ported from `cursor-team-kit`. |

Cursor features with no s-tack counterpart yet have their own issues: the control skills in #22, and Automations and Cursor Projects in #31.
