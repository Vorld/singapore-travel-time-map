#!/usr/bin/env bash
# Validates a commit message file against Conventional Commits (conventionalcommits.org).
# Usage: check-commit-msg.sh <path-to-message-file>
set -euo pipefail

subject="$(head -n1 "$1")"

# Merge/revert commits are produced by git itself and are exempt.
case "$subject" in
  "Merge "*|"Revert "*) exit 0 ;;
esac

pattern='^(feat|fix|refactor|test|docs|chore|ci|perf)(\([a-z0-9-]+\))?!?: .+'

if [[ ! "$subject" =~ $pattern ]]; then
  echo "✗ Not a conventional commit: \"$subject\"" >&2
  echo "  Expected: type(scope): imperative summary" >&2
  echo "  Types: feat fix refactor test docs chore ci perf  (scope optional, ! for breaking)" >&2
  exit 1
fi

if (( ${#subject} > 72 )); then
  echo "✗ Subject exceeds 72 characters (${#subject}): \"$subject\"" >&2
  exit 1
fi
