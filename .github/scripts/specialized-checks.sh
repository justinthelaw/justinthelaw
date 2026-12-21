#!/usr/bin/env bash
set -euo pipefail

# Diff the checked-out merge result against its base, without API file limits.
git diff --name-only -z --no-renames "$1" "$2" | {
  game=false
  profile=false
  while IFS= read -r -d '' path; do
    case "$path" in
    games/pokemon-dungeon-reimagined/* | tools/pokemon-dungeon/* | \
      .nvmrc | .npmrc | .github/workflows/game-static.yml)
      game=true
      ;;
    llm/* | src/config/public-profile.json | .python-version | .github/workflows/llm.test.yml)
      profile=true
      ;;
    .github/workflows/app.test.yml | .github/scripts/*)
      game=true
      profile=true
      ;;
    esac
  done
  printf 'game=%s\nprofile=%s\n' "$game" "$profile"
}
