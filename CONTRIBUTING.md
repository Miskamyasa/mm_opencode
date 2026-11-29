# Development

This fork keeps the local OpenCode runtime. See `README.md` for supported and removed features.

## Setup

Use the Bun version in `package.json`, then run:

```sh
bun install
bun dev
```

## Checks

```sh
bun typecheck
bun run --cwd packages/opencode test
```

Do not run tests from the repository root.

## Local build

```sh
bun run --cwd packages/opencode build --single
```

The executable is written under `packages/opencode/dist/`.

## Internal API and SDK

The TUI, non-interactive CLI, and plugins call the internal API without a network listener. When API or configuration schemas change, regenerate both SDK clients and the OpenAPI document:

```sh
bun script/generate.ts
```

## Repository layout

- `packages/opencode/`: runtime, internal API, CLI, and TUI
- `packages/sdk/js/`: SDK clients and local TUI launcher
- `packages/plugin/`: plugin authoring types
- `packages/util/`: shared utilities
- `packages/script/`: local build version metadata
- `packages/web/`: upstream documentation reference material

Follow the applicable `AGENTS.md` files. Test actual behavior and avoid mocks when possible.
