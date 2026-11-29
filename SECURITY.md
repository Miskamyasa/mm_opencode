# Security

OpenCode runs locally and gives an agent access to shell commands, files, and web tools.

## No sandbox

The permission system requests approval for tool use. It does not provide security isolation. Use a container or VM if you need isolation.

## Internal API

The TUI and non-interactive CLI use an in-process API. This fork does not expose an OpenCode network server. Provider and MCP authentication can still use local OAuth callback listeners.

## Trust boundaries

- Your configured model providers receive conversation data under their own policies.
- External MCP servers run outside the runtime's trust boundary.
- Configuration files, plugins, and custom tools are trusted executable inputs.
