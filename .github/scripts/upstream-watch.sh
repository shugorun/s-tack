#!/usr/bin/env bash
# Lists the upstream pstack commits that change the imported tree after the commit that the
# "Synced through" line in NOTICE.md names, and keeps one open issue that lists them.
# Closes that issue when nothing is listed. With --dry-run, prints the issue body and writes nothing.
# Run it from the repository root. Needs gh, signed in or with GH_TOKEN, and GH_REPO outside a checkout.

set -euo pipefail

upstream=cursor/plugins
tree=harness/pstack/claude-code
title="Upstream pstack changes to port"
dry_run=false
[ "${1:-}" = --dry-run ] && dry_run=true

synced=$(grep -oE 'Synced through: `cursor/plugins@[0-9a-f]{40}`' NOTICE.md | grep -oE '[0-9a-f]{40}' || true)
if [ -z "$synced" ]; then
  echo "NOTICE.md has no line like: Synced through: \`cursor/plugins@<40-character sha>\`" >&2
  exit 1
fi

# Commits reachable from upstream main and not from the synced commit, so the list goes by ancestry, not by date.
range=$(gh api --paginate "repos/$upstream/compare/$synced...main?per_page=100" --jq '.commits[].sha')
commits=""
if [ -n "$range" ]; then
  # Of those, the ones that change the tree. Backticks are dropped so each subject fits in a code span,
  # which also keeps @names and #numbers from linking.
  commits=$(gh api --paginate "repos/$upstream/commits?sha=main&path=$tree&per_page=100" \
    --jq ".[] | \"\\(.sha) - [\\(.sha[0:9])](https://github.com/$upstream/commit/\\(.sha)) \\(.commit.committer.date[0:10]) \`\\(.commit.message | split(\"\\n\")[0] | gsub(\"\`\"; \"\"))\`\"" \
    | grep -F -f <(printf '%s\n' "$range") | cut -d ' ' -f 2- || true)
fi
head=$(gh api "repos/$upstream/commits/main" --jq '.sha[0:9]')

if [ -z "$commits" ]; then
  body=""
else
  body="s-tack is synced with upstream pstack through \`$upstream@${synced:0:9}\`, per the Synced through line in NOTICE.md. These commits on upstream \`main\` (now at \`${head}\`) change \`$tree\`, the tree s-tack imported, newest first:

$commits

To port them, compare each commit's changes under \`$tree\` with s-tack's files, port what fits s-tack, and record anything skipped and why in NOTICE.md. Then set the Synced through line to the newest commit handled. This issue closes on the next run that finds nothing to list.

Kept up to date by \`.github/workflows/upstream-watch.yml\`."
fi

if $dry_run; then
  if [ -z "$body" ]; then echo "Nothing to port after $upstream@${synced:0:9}."; else printf '%s\n' "$body"; fi
  exit 0
fi

# Everything below uses the REST API, not GraphQL as gh issue does: GraphQL failed on the first run.
# Listing, not search, so a just-created issue is found before the search index has it.
issue=$(gh api --paginate "repos/{owner}/{repo}/issues?state=open&per_page=100" \
  --jq ".[] | select(.pull_request == null and .title == \"$title\") | .number" | sed -n 1p)
body_file=$(mktemp)
printf '%s\n' "$body" > "$body_file"

if [ -z "$body" ]; then
  if [ -n "$issue" ]; then
    gh api "repos/{owner}/{repo}/issues/$issue/comments" --silent \
      -f body="Nothing left to port: NOTICE.md is synced through \`$upstream@${synced:0:9}\`."
    gh api -X PATCH "repos/{owner}/{repo}/issues/$issue" --silent -f state=closed -f state_reason=completed
  fi
  echo "Nothing to port after $upstream@${synced:0:9}."
elif [ -n "$issue" ]; then
  gh api -X PATCH "repos/{owner}/{repo}/issues/$issue" -F body=@"$body_file" --jq .html_url
else
  gh api "repos/{owner}/{repo}/issues" -f title="$title" -F body=@"$body_file" --jq .html_url
fi
