#!/usr/bin/env bash
set -euo pipefail

script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/specialized-checks.sh"
repo="$(mktemp -d)"
trap 'rm -rf "$repo"' EXIT
cd "$repo"
git init -q
git config user.name CI
git config user.email ci@example.invalid
git commit -qm base --allow-empty
base="$(git rev-parse HEAD)"

check() {
  local path="$1" expected="$2" actual
  mkdir -p "$(dirname "$path")"
  printf 'fixture\n' > "$path"
  git add -- "$path"
  git commit -qm fixture
  actual="$(bash "$script" "$base" HEAD)"
  if [[ "$actual" != "$expected" ]]; then
    printf 'Wrong checks for %q:\n%s\n' "$path" "$actual" >&2
    return 1
  fi
  git reset --quiet --hard "$base"
}

check 'docs/CONTRIBUTING.md' $'game=false\nprofile=false'
check 'games/pokemon-dungeon-reimagined/asset with spaces' $'game=true\nprofile=false'
check 'tools/pokemon-dungeon/package-lock.json' $'game=true\nprofile=false'
check 'llm/requirements.lock' $'game=false\nprofile=true'
check 'src/config/public-profile.json' $'game=false\nprofile=true'
check '.python-version' $'game=false\nprofile=true'
check '.github/workflows/app.test.yml' $'game=true\nprofile=true'

if bash "$script" invalid-ref HEAD; then
  echo 'An unreadable diff must fail, not skip both checks.' >&2
  exit 1
fi
