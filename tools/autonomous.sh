#!/bin/bash
# The whole pipeline, one command.
#
#   tools/autonomous.sh                     # the smoke pass on the Colab T4
#   tools/autonomous.sh --pass owed         # lines 44-71 and the end card
#
# What runs, in order:
#   1. the Colab lane, unattended, through the agent-browser Chrome session
#      (mimo-v2.6:latest and gemma4:12b on a free T4 — both CUDA seats, and
#      both take images)
#   2. the GitHub macOS lane for the MLX pair (molmo3:8b and
#      pplx-decider-flash:4b) — only when this branch has a remote and the
#      owner has said yes to a push; otherwise it says so and stops there
#   3. the blind A/B between the seats whose answers are home, and the
#      agreement table
#
# The laptop's own CPU lane stays out of this: the owner's instruction is that
# nothing runs on their CPU.

set -euo pipefail
cd "$(dirname "$0")/.."
PASS="smoke"
MODELS="mimo-v2.6:latest,gemma4:12b"
while [ $# -gt 0 ]; do
  case "$1" in
    --pass) PASS="$2"; shift 2 ;;
    --models) MODELS="$2"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

echo "=== the Colab lane: $MODELS on pass $PASS ==="
node tools/colab_autonomous.mjs --pass "$PASS" --models "$MODELS"

echo
echo "=== the GitHub macOS lane: the MLX pair ==="
if git remote get-url origin >/dev/null 2>&1; then
  echo "this branch has a remote. Dispatch with:"
  echo "  gh workflow run vision-judge.yml -f pass=$PASS -f model=molmo3:8b"
  echo "  gh workflow run vision-judge.yml -f pass=$PASS -f model=pplx-decider-flash:4b"
  echo "(the owner's yes to a push is the gate; nothing is pushed by this script)"
else
  echo "no remote on this repo yet — the macOS lane keeps its workflow and waits."
fi

echo
echo "=== the blind A/B between the seats whose answers are home ==="
for slug in .100x/vision/colab/findings-*.md; do
  [ -e "$slug" ] || continue
  echo "home: $slug"
done
echo "then: node tools/ab_compare.mjs --a <slug-a> --b <slug-b>  (the key stays in .100x/vision/ab/key.md)"