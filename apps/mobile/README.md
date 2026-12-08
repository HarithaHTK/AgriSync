# AgriSync mobile

Flutter app for AgriSync buyers, sellers and suppliers. Android first.

## Run

Needs Flutter 3.50 or later. Start the API from the repo root with `pnpm dev`, then in `apps/mobile`:

```bash
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3001    # Android emulator
flutter run --dart-define=API_BASE_URL=http://localhost:3001   # iOS simulator
```

On a real phone, use your computer's network address instead.

## Check

```bash
./tool/check.sh    # format, API client, analyze, test
```

## Docs

| Doc | What |
|---|---|
| [AGENTS.md](AGENTS.md) | Rules for coding agents, and when a task is done |
| [docs/demo-guide.md](docs/demo-guide.md) | Showing the app: setup and a 10 minute script |
| [docs/roadmap.md](docs/roadmap.md) | Tasks in order |
| [docs/product-scope.md](docs/product-scope.md) | Features by role |
| [docs/architecture.md](docs/architecture.md) | Code structure |
| [docs/design-system.md](docs/design-system.md) | Look, components and wording |
| [docs/decisions.md](docs/decisions.md) | What was decided and why |
