#!/usr/bin/env bash
# PreToolUse hook (Bash): looks at a "git commit" before it runs.
#   1. A file that usually holds secrets is staged: refused, every time.
#   2. Code changed, nothing under docs/: refused once per set of files, so the
#      question gets asked. The same commit run again goes through (a small
#      visual tweak has nothing to document).
# Exit 2 = refused, stderr goes back to Claude. Any internal error lets the
# commit through: a missed reminder beats a commit that can't be made.
set -uo pipefail

INPUT="$(cat 2>/dev/null || true)"
case "$INPUT" in *"git commit"*|*"git -C "*" commit"*) ;; *) exit 0 ;; esac

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
STAGED="$(git diff --cached --name-only --diff-filter=ACMR 2>/dev/null)" || exit 0
case "$INPUT" in *"commit -a"*|*"commit -qa"*|*"commit --all"*) STAGED="$STAGED"$'\n'"$(git diff --name-only --diff-filter=ACMR 2>/dev/null)" ;; esac
[ -z "${STAGED//[$'\n ']/}" ] && exit 0

SECRETS="$(printf '%s\n' "$STAGED" | grep -E '(^|/)(\.env(\.[^/]+)?|\.dev\.vars|credentials\.json|id_(rsa|ed25519|ecdsa))$|\.(pem|p12|pfx|key|keystore)$' | grep -vE '\.(example|sample|template|dist)$' || true)"
if [ -n "$SECRETS" ]; then
  {
    echo "Commit refused: these files usually hold secrets."
    printf '%s\n' "$SECRETS" | sed 's/^/  - /'
    echo "Unstage them (git restore --staged <file>) and add them to .gitignore. Don't print their content."
  } >&2
  exit 2
fi

printf '%s\n' "$STAGED" | grep -qE '(^|/)docs/|\.md$' && exit 0
CODE="$(printf '%s\n' "$STAGED" | grep -E '\.(tsx?|jsx?|mjs|vue|svelte|astro|py|go|rb|php|java|kt|swift|rs|cs|sql)$' || true)"
[ -z "$CODE" ] && exit 0

STATE_DIR="$HOME/.cache/claude-dev-workflow"
KEY="$(printf '%s\n%s' "$PWD" "$STAGED" | cksum | tr ' ' '-')"
[ -f "$STATE_DIR/commit-$KEY" ] && exit 0
mkdir -p "$STATE_DIR" 2>/dev/null && : > "$STATE_DIR/commit-$KEY" 2>/dev/null || exit 0

{
  echo "This commit changes code and nothing in docs/:"
  printf '%s\n' "$CODE" | head -15 | sed 's/^/  - /'
  echo "Does it make a page of docs/ wrong or incomplete (PAGES, COMPONENTS, DATABASE, DECISIONS, ERRORS, CHANGELOG)? Update it in the same commit."
  echo "Nothing to change: run the same commit again, this is only asked once for these files."
} >&2
exit 2
