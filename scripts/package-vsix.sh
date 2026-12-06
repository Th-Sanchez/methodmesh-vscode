#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

if [[ "${1:-}" == "--bundle-jar" ]]; then
  JAR_SRC="$REPO_ROOT/../methodmesh-api/target/methodmesh-standalone.jar"
  if [[ ! -f "$JAR_SRC" ]]; then
    echo "Standalone JAR not found at $JAR_SRC. Run methodmesh-api/scripts/build-standalone.sh first." >&2
    exit 1
  fi
  mkdir -p "$REPO_ROOT/backend"
  cp "$JAR_SRC" "$REPO_ROOT/backend/methodmesh-standalone.jar"
  echo "Bundled methodmesh-standalone.jar into backend/"
fi

npm run compile
npx --yes @vscode/vsce package --allow-missing-repository
echo "VSIX packaged successfully."
