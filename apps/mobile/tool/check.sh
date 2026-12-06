#!/usr/bin/env bash
# Every check a change must pass. There is no CI, so run this before each commit.
set -euo pipefail
cd "$(dirname "$0")/.."

dart format --output=none --set-exit-if-changed lib test
flutter analyze
flutter test
