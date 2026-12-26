# NOTICE

s-tack is a fork of **pstack** by Lauren Tan ([poteto](https://github.com/poteto)), released under the MIT License.

- Upstream: <https://github.com/cursor/plugins/tree/main/pstack>
- Imported tree: `harness/pstack/claude-code` (the Claude Code build of pstack)
- Imported from: `cursor/plugins@398a4386fc824cb5e5aa538b156fccc93c73857a` (2026-12-01), pstack v0.15.50
- Import commit in this repository: the first commit, kept byte-for-byte identical to upstream
- Synced through: `cursor/plugins@aa9d1dfec8a1e0a24e6cd71fb4f85d8ce66e75cb`. Upstream changes to the imported tree after this commit are not in s-tack yet. `.github/workflows/upstream-watch.yml` lists them in an issue every Monday.

The original copyright notice is kept in [LICENSE](./LICENSE). Every change made after the import is visible with:

```bash
git diff <first-commit> HEAD
```

## Changes from upstream

- Renamed the plugin to `s-tack`, added a marketplace definition, made line endings LF on every checkout, and updated the `pstack:` command and agent prefixes to `s-tack:`.
- Removed the pinned `version` from both manifests, so every pushed commit is a new version that installs can update to.
- Seated Codex in the panel roles: a `codex <effort>` role value, and the default Gemini seat, runs through `codex exec`, as arena's Codex seats section describes.
- Arena prefers a judge that no runner shares a model with, and treats a vote for a candidate of the voter's own model, the judge's or the picker's, as weak evidence.
- Skills name Claude Code's tools, paths, and models, and link the skills they use, so none reads an adapter at run time. `docs/harness/claude-code.md` maps upstream's Cursor names for porting (#33).
- Rewrote the README for s-tack in place of upstream's, and the guide's install and usage steps for Claude Code (#32).
- Moved Cursor's `/loop`, `create-skill`, and Plan Mode to Claude Code's `loop` skill, Anthropic's `skill-creator`, and Claude Code's plan mode (#29).
- Kept poteto-mode on across compactions, resumes, and forks with hooks and a decision trail for every run, and let the model invoke it (#19, #25). `show-me-your-work`'s `log.sh` became `log.mjs`.
- Bundled `deslop`, which upstream takes from Cursor's `cursor-team-kit` plugin (#22). See below.

## Skills from cursor-team-kit

These skills come from Cursor's `cursor-team-kit` plugin (<https://github.com/cursor/plugins/tree/main/cursor-team-kit>), also under the MIT License. Each skill's folder keeps Cursor's copyright notice in its `LICENSE` file.

- `skills/deslop`: from `cursor/plugins@b21ab167c8d6aad6e4d91bc0de429eedd49665ed`. It checks the diff against trunk, the default branch that `gh` reports, instead of `main`.
