#!/bin/bash
# Drive the Kaggle GPU lane: push the kernel, watch it, bring the findings home.
#
#   tools/kaggle/run.sh --pass owed --model mimo-v2.6:latest [--zip-url <url>]
#
# Needs the kaggle CLI and an authenticated account:
#   pip install kaggle
#   kaggle configure            # or drop kaggle.json in ~/.kaggle/ — yours to do
# and the kernel's id in kernel-metadata.json set to YOUR_KAGGLE_USER/knock-vision-judge.
#
# The kernel runs CUDA seats only: molmo3:8b and pplx-decider-flash:4b answered
# "requires MLX support" everywhere but Apple silicon, so they stay on the
# macOS GitHub lane and this lane carries mimo-v2.6:latest (or qwen3-vl:4b).
#
# The project reaches the kernel by a dataset mount or a zip URL (the repo
# tarball once this folder is on GitHub). Findings come back as kernel output.

set -euo pipefail
cd "$(dirname "$0")/../.."
PASS="smoke"
MODEL="mimo-v2.6:latest"
ZIP_URL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --pass) PASS="$2"; shift 2 ;;
    --model) MODEL="$2"; shift 2 ;;
    --zip-url) ZIP_URL="$2"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

KERNEL_DIR="tools/kaggle"
ID=$(python -c "import json; print(json.load(open('$KERNEL_DIR/kernel-metadata.json'))['id'])")
if [ "$ID" = "YOUR_KAGGLE_USER/knock-vision-judge" ]; then
  echo "set the kernel id in $KERNEL_DIR/kernel-metadata.json to your account first" >&2
  exit 2
fi

cat > "$KERNEL_DIR/run-config.json" <<EOF
{"model": "$MODEL", "pass": "$PASS", "zip_url": ${ZIP_URL:+\"$ZIP_URL\"}${ZIP_URL:-null}}
EOF
echo "run-config: $(cat "$KERNEL_DIR/run-config.json")"

echo "pushing $ID ..."
kaggle kernels push -p "$KERNEL_DIR"

echo "watching (poll every 30 s; a pull and a pass take a few minutes on a T4)"
for i in $(seq 1 120); do
  STATUS=$(kaggle kernels status "$ID" 2>/dev/null || true)
  echo "$STATUS" | grep -qE 'complete|error|cancel' && { echo "$STATUS"; break; }
  sleep 30
done

echo "bringing the findings home ..."
mkdir -p .100x/vision/colab
kaggle kernels output "$ID" -p .100x/vision/colab/
ls -la .100x/vision/colab/ | head -10