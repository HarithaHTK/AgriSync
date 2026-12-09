# AgriSync mobile: guide for coding agents

Flutter app for buyers, sellers and suppliers. Many users are farmers outdoors on inexpensive Android phones with weak
signal. Simple and readable beats clever.

## Read what the task needs

| Doc | When |
|---|---|
| `docs/roadmap.md` | Picking up work: ordered tasks, dependencies, acceptance criteria |
| `docs/product-scope.md` | Any feature: who it's for, which endpoints, what is out of scope |
| `docs/architecture.md` | Any code: folders, layers, state, API client, errors |
| `docs/design-system.md` | Any screen or widget: tokens, components, wording, banned styles |
| `docs/decisions.md` | Before questioning or changing a choice |
| `docs/features/_template.md` | Before a feature with more than one screen: write its spec first |

## This Flutter is newer than your training data

The project uses Flutter 3.50 and Dart 3.14.

- Material is a separate package. Import `package:material_ui/material_ui.dart`, **never**
  `package:flutter/material.dart`. For Cupertino, use `package:cupertino_ui/cupertino_ui.dart`.
- `GlobalMaterialLocalizations` also comes from `material_ui`, not `flutter_localizations`.
- Dio is the only HTTP package. Don't add retrofit, json_serializable or build_runner.
- Riverpod is 3.x and go_router is 18.x. Older tutorials don't match.
- If you aren't sure an API exists, read the package source in `~/.pub-cache/hosted/pub.dev/<package>-<version>/`.
- Add packages with `flutter pub add <name>`. Don't write version numbers from memory.

## Rules

1. **No business rules in Dart.** Show what the API returns and send what the user chose.
2. **Layers go one way:** screen → controller → repository → generated API client. Widgets never call the API.
3. **Never edit `lib/core/api/generated/`.** Regenerate it. Don't write a second model for something already there.
4. **No raw design values in features.** Colours, text styles, spacing and radii come from `lib/core/theme/`.
5. **No text in widgets.** Every user-facing string is in the ARB file, because Sinhala and Tamil come later.
6. **Every screen that loads data handles four states:** loading, data, empty, and error with a retry.
7. **Never retry a write automatically.** Disable the button while a POST, PATCH or DELETE is in flight.
8. **One feature per task.** Don't refactor unrelated code or add a package without a line in `docs/decisions.md`.
9. **Reuse before creating.** Check `lib/core/widgets/` first. Move a widget there when a second feature needs it.

The visual rules are strict: no gradients, no emojis, no decoration. See "Never do this" in `docs/design-system.md`.

## Commands (run in `apps/mobile`)

```bash
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3001    # Android emulator
flutter run --dart-define=API_BASE_URL=http://localhost:3001   # iOS simulator
# Add --dart-define=MAPS_API_KEY=<key> for the locations map (M45). Never commit the key.
dart run swagger_parser                                        # after docs/openapi.yaml changes
flutter gen-l10n                                               # after editing lib/l10n/app_en.arb
./tool/check.sh                                                # format, API client, analyze, test
```

The API must be running (`pnpm dev` at the repo root). Demo sign-ins are in the root `README.md`, under "Tests".

## A task is done when

- [ ] The acceptance criteria in `docs/roadmap.md` or the feature spec are met.
- [ ] `./tool/check.sh` passes. There is no CI, so this is the only automatic check. Never skip it.
- [ ] New controllers have unit tests; new screens have widget tests for all four states.
- [ ] You ran the screen, took a screenshot in light and dark, looked at it, and went through the checklist in
      `docs/design-system.md`. If you couldn't run it, say so.
- [ ] The work is committed on the task's own branch (see "Branches and commits" in the root `AGENTS.md`).
- [ ] Docs are updated if behaviour or a decision changed, and the task is ticked in `docs/roadmap.md`.

Screenshots: `adb exec-out screencap -p > shot.png` (Android) or `xcrun simctl io booted screenshot shot.png` (iOS).
Don't commit them. To open one screen of an installed debug build directly:
`adb shell am start -n com.agrisync.agrisync/.MainActivity --es route /gallery/list` (stop the app first).

`/gallery` shows every shared widget in debug builds. Add new ones to it; a test opens each page at 200% text.

## Stop and ask the owner when

- the API lacks something you need and the fix isn't already in `docs/roadmap.md`
- a requirement conflicts with `docs/decisions.md` or `docs/qa/business-rule-decisions.md`
- the task needs an account, key or payment (Firebase, Google Maps, app stores)
