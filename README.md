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

An explicitly configured provider inherits model metadata from models.dev when its ID is in the catalog. Otherwise, define its `models` in configuration. Custom providers must use the OpenAI-compatible API (`@ai-sdk/openai-compatible`). Select a model with `model: "provider/model"` or the model picker.

---

## Customize instructions

Add agent-specific guidance to a shared coding baseline.

**Breaking change:** JSON `agent.<name>.prompt` values and agent/mode Markdown bodies now add instructions to the canonical coding base at `packages/opencode/src/session/prompt/system.txt`, rather than replacing it. All models and providers use this base; changing model selection does not switch it.

Keep the existing `prompt` field: ordinary coding presets have no `append_prompt` alias or full-base override. Remove copied whole-harness instructions and keep only the agent's specialization; existing files are not migrated automatically.

For example, configure a review agent in JSON:

```json
{
  "agent": {
    "review": {
      "description": "Review code for correctness and security",
      "prompt": "Review code for correctness and security. Report findings without editing files."
    }
  }
}
```

The equivalent agent Markdown file (`.opencode/agents/review.md`) is shown below; legacy mode Markdown bodies have the same additive semantics.

```markdown
---
description: Review code for correctness and security
---

Review code for correctness and security. Report findings without editing files.
```

You can also set `prompt` to `"{file:./prompts/review.txt}"`; the file reference resolves relative to the configuration file. Configuration precedence is unchanged: a later layer replaces the `prompt` value, rather than concatenating values across layers.

Composition order is coding base → agent instructions → environment → project/global configured instructions → structured-output instructions, if any → current request system instructions. Plugins can still mutate the system instructions.

Title generation, compaction, and agent generation use task-specific prompts without the shared coding baseline. Generated agent JSON keeps the `systemPrompt` field name, but its content is specialized instructions appended to the base, not a full operating manual.

SDK serialization and authentication wrappers remain in place: Codex OAuth sends resolved, transformed instructions in `instructions`, without duplicate system/developer input. The pinned Anthropic authentication plugin is unchanged, including its identity prefix and OAuth branding replacements.

Permissions, tool availability, and model capabilities are unchanged; a request to review without editing is guidance, not a read-only sandbox. A shared base does not imply identical final bytes across providers or guarantee equivalent behavior.

---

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

The upstream documentation website and cloud deployment infrastructure are not included in this fork.
