# OpenCode runtime fork

This fork starts from OpenCode v1.1.63 and keeps local terminal operation.

## Available features

- Interactive TUI: `opencode [project]`
- Non-interactive execution: `opencode run "your prompt"`
- Build and Plan agents, subagents, skills, custom commands, and plugins
- File, shell, search, web, LSP, and formatting tools
- Provider authentication, including GitHub Copilot
- Local sessions, permissions, snapshots, worktrees, and JSON-file import/export

The TUI, CLI, and plugins use an internal API and SDK client. The runtime does not expose a network server.

## Development

Use the Bun version in `package.json`.

```sh
bun install
bun dev
bun run --cwd packages/opencode typecheck
bun run --cwd packages/opencode test
```

Build a local executable:

```sh
bun run --cwd packages/opencode build --single
```

## Removed features

Slack, GitHub automation and PR commands, VS Code and Zed extensions, ACP, browser and desktop clients, hosted console and enterprise services, hosted API, session sharing, OpenCode Zen, network serving, releases, publishing, and AI repository automation are removed.

Configuration fields for removed features are invalid. Remove `server`, `share`, `autoshare`, `enterprise`, `autoupdate`, and sharing keybindings from existing configuration. Select a provider other than `opencode` for models and credentials. User files are not migrated automatically.

Documentation under `packages/web/` contains upstream reference material. It can describe features removed from this fork; this README defines the supported feature scope.
