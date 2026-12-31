#!/usr/bin/env bash
# Runs the repository checks against the plugin tree at $1 and prints one Markdown table row per check:
#   | <check> | pass / FAIL / n/a |
# Each check's own output goes to stderr. Exits 1 when any check fails.
# The checks come from the copy of this script that runs, so a workflow that runs main's copy against a pull
# request's tree checks that tree with main's rules.

set -uo pipefail

dir=$(cd "$1" && pwd)
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
failed=0

check() {
  local name=$1 needs=$2
  shift 2
  if [ ! -e "$dir/$needs" ]; then
    echo "| $name | n/a |"
    return
  fi
  echo "::group::$name" >&2
  if (cd "$dir" && "$@") >&2 2>&1; then
    echo "| $name | pass |"
  else
    echo "| $name | FAIL |"
    failed=1
  fi
  echo "::endgroup::" >&2
}

check "claude plugin validate" .claude-plugin/plugin.json \
  claude plugin validate .
check "docs: links, skill index, manifests" skills/poteto-help/SKILL.md \
  node "$here/check-docs.mjs" .
# Windows checkouts drop the executable bit on commit, and the scripts that skills and tests run directly then
# fail on macOS and Linux with EACCES, so every tracked file that starts with #! must be executable.
check "executable bits on #! files" .git \
  bash -c 'git ls-files -s | { status=0; while read -r mode _ _ file; do
    [ "$mode" = 100755 ] || [ "$(head -c 2 "$file")" != "#!" ] || { echo "not executable: $file"; status=1; }
  done; exit $status; }'
check "hook and trail tests" hooks/hooks.json \
  node --test hooks/mode.test.mjs hooks/push.test.mjs hooks/trunk.test.mjs skills/show-me-your-work/scripts/log.test.mjs
check "watch-pr tests and typecheck" skills/poteto-mode/scripts/package.json \
  bash -c 'cd skills/poteto-mode/scripts && bun install --frozen-lockfile && bun test watch-pr && bun run typecheck'
check "statechart tests" skills/statechart/scripts/package.json \
  bash -c 'cd skills/statechart/scripts && npm install --no-save --no-audit --no-fund && node --disable-warning=ExperimentalWarning --test --test-timeout=300000 test/*.test.ts'

exit $failed
