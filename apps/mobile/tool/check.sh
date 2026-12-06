#!/usr/bin/env bash
# Every check a change must pass. There is no CI, so run this before each commit.
set -euo pipefail
cd "$(dirname "$0")/.."

dart format --output=none --set-exit-if-changed lib test
# Fails if docs/openapi.yaml changed and the client wasn't regenerated. The
# warnings about duplicate operation IDs are expected, so they're hidden.
dart run swagger_parser --check 2> >(grep -v duplicateOperationId >&2)
flutter analyze
flutter test
