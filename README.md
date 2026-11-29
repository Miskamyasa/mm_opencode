# OpenCode runtime fork

This fork starts from OpenCode v1.1.63 and keeps local terminal operation.

## Available features

- Interactive TUI: `opencode [project]`
- Non-interactive execution: `opencode run "your prompt"`
- Build and Plan agents, subagents, skills, custom commands, and plugins
- File, shell, search, web, LSP, and formatting tools
- Provider authentication, except OpenCode Zen, Copilot, and GitLab
- Local sessions, permissions, and JSON-file import/export

The TUI, CLI, and plugins use an internal API and SDK client. The runtime does not expose a network server.

## Development

Use Bun 1.3.5, as declared in `package.json`. Bun 1.4.5 does not start this TUI reliably.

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

Slack, GitHub automation and PR commands, VS Code and Zed extensions, ACP, browser and desktop clients, hosted console and enterprise services, hosted API, session sharing, OpenCode Zen, network serving, releases, publishing, GitHub Actions workflows, Copilot, GitLab, snapshots, session undo/redo, session change lists, and application Git integration are removed. The shell tool can still run Git commands.

Configuration fields for removed features are invalid. Remove `server`, `share`, `autoshare`, `enterprise`, `autoupdate`, `snapshot`, sharing keybindings, `messages_undo`, `messages_redo`, and Copilot-specific provider options from existing configuration. Select a provider other than `opencode`, `github-copilot`, `github-copilot-enterprise`, or `gitlab` for models and credentials. User files are not migrated automatically.

Projects use the absolute launch directory as their identity. Launch from the same directory to see its sessions. Sessions stored under old Git-based project IDs remain on disk but do not appear in the new project list.

Documentation under `packages/web/` contains upstream reference material. It can describe features removed from this fork; this README defines the supported feature scope.
