#!/usr/bin/env bash
# Used by .github/workflows/publish-insights.yml, with main checked out.
# Copies weekly-insights.js from the digest commit, and refuses the commit if it touches
# any other file or if main's copy has changed since the digest was started.
#
#   bash scripts/take-insights.sh <commit>
set -euo pipefail

sha="$1"
file="weekly-insights.js"
base=$(git merge-base HEAD "$sha")

changed=$(git diff --name-only "$base" "$sha")
if [ "$changed" != "$file" ]; then
  echo "REFUSED: the digest branch must change $file and nothing else. It changes:"
  echo "${changed:-(nothing)}"
  exit 1
fi

if ! git diff --quiet "$base" HEAD -- "$file"; then
  echo "REFUSED: $file changed on main after this digest was started. Run the digest task again."
  exit 1
fi

git checkout "$sha" -- "$file"
echo "OK: took $file from $sha"
