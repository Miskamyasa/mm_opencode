# OpenCode runtime fork

This fork starts from OpenCode v1.1.63 and keeps local terminal operation.

## Available features

- Interactive TUI: `opencode [project]`
- Non-interactive execution: `opencode run "your prompt"`
- Build and Plan agents, subagents, skills, custom commands, and plugins
- File, shell, search, web, LSP, and formatting tools
- OpenAI and Anthropic authentication, Ollama Cloud, and configured custom providers
- Local sessions, permissions, and JSON-file import/export

The TUI, CLI, and plugins use an internal API and SDK client. The runtime does not expose a network server.

## Providers

OpenAI and Anthropic are the primary built-in providers. Ollama Cloud is also available (`ollama-cloud`, using `OLLAMA_API_KEY`). Other providers are not detected from environment variables or saved credentials unless you configure them explicitly.

Custom OpenAI-compatible endpoints remain supported:

```json
{
  "provider": {
    "neuralwatt": {
      "name": "Neuralwatt",
      "npm": "@ai-sdk/openai-compatible",
      "options": {
        "baseURL": "https://api.neuralwatt.com/v1",
        "apiKey": "{env:NEURALWATT_API_KEY}"
      }
    }
  }
}
```

An explicitly configured provider inherits model metadata from models.dev when its ID is in the catalog. Otherwise, define its `models` in configuration. A custom provider can also use an external SDK adapter; these adapters are not bundled. Select a model with `model: "provider/model"` or the model picker.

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

Configuration fields for removed features are invalid. Remove `server`, `share`, `autoshare`, `enterprise`, `autoupdate`, `snapshot`, sharing keybindings, `messages_undo`, `messages_redo`, and Copilot-specific provider options from existing configuration. Only OpenAI, Anthropic, and Ollama Cloud have built-in integrations. Other provider IDs require explicit custom configuration; their former authentication and provider-specific integrations are not restored. User files are not migrated automatically.

Projects use the absolute launch directory as their identity. Launch from the same directory to see its sessions. Sessions stored under old Git-based project IDs remain on disk but do not appear in the new project list.

Documentation under `packages/web/` contains upstream reference material. It can describe features removed from this fork; this README defines the supported feature scope.
