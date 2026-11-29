import { expect, test } from "bun:test"
import { tmpdir } from "../fixture/fixture"
import { fileURLToPath } from "node:url"

const entry = fileURLToPath(new URL("../../src/index.ts", import.meta.url))

function cli(directory: string, args: string[], config = {}) {
  return Bun.spawn(
    [
      process.execPath,
      `--tsconfig-override=${fileURLToPath(new URL("../../tsconfig.json", import.meta.url))}`,
      `--preload=${import.meta.resolve("@opentui/solid/preload")}`,
      "run",
      "--conditions=browser",
      entry,
      ...args,
    ],
    {
      cwd: directory,
      env: {
        ...process.env,
        OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
        OPENCODE_DISABLE_PROJECT_CONFIG: "1",
        OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
        OPENCODE_DISABLE_MODELS_FETCH: "1",
      },
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    },
  )
}

test("CLI exposes local commands without removed network options", async () => {
  await using tmp = await tmpdir()
  const child = cli(tmp.path, ["--help"])
  const output = await new Response(child.stdout).text()
  expect(await child.exited).toBe(0)
  expect(output).toContain("start opencode tui")
  expect(output).toContain("run opencode with a message")
  for (const command of ["serve", "web", "attach", "github", "pr", "acp", "upgrade"]) {
    expect(output).not.toMatch(new RegExp(`opencode ${command}(?: |$)`))
  }
  expect(output).not.toContain("--hostname")
  expect(output).not.toContain("--port")

  const run = cli(tmp.path, ["run", "--help"])
  const help = await new Response(run.stdout).text()
  expect(await run.exited).toBe(0)
  for (const option of ["--attach", "--share", "--port"]) expect(help).not.toContain(option)
})

test("inline configuration reports removed fields and Zen selections", async () => {
  await using tmp = await tmpdir()
  for (const config of [
    { share: "disabled" },
    { server: {} },
    { enterprise: {} },
    { autoupdate: false },
    { model: "opencode/gpt-5" },
    { provider: { opencode: {} } },
  ]) {
    const child = cli(tmp.path, ["debug", "config"], config)
    const [error, code] = await Promise.all([new Response(child.stderr).text(), child.exited])
    expect(code).toBe(1)
    expect(error).toContain("Configuration is invalid at OPENCODE_CONFIG_CONTENT")
  }
}, 30000)

test("TUI reports startup errors and exits without waiting for keyboard input", async () => {
  await using tmp = await tmpdir()
  const child = cli(tmp.path, [], { share: "disabled" })
  const [output, error, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  expect(code).toBe(1)
  expect(output + error).toContain("Configuration is invalid at OPENCODE_CONFIG_CONTENT")
  expect(output + error).toContain("Starting OpenCode")
}, 15000)

test("run completes through the internal API and exports a local session", async () => {
  await using tmp = await tmpdir()
  using server = Bun.serve({
    port: 0,
    fetch: () =>
      new Response(
        [
          `data: ${JSON.stringify({ id: "local", object: "chat.completion.chunk", choices: [{ delta: { role: "assistant", content: "Local runtime works" } }] })}`,
          `data: ${JSON.stringify({ id: "local", object: "chat.completion.chunk", choices: [{ delta: {}, finish_reason: "stop" }] })}`,
          "data: [DONE]",
          "",
        ].join("\n\n"),
        { headers: { "Content-Type": "text/event-stream" } },
      ),
  })
  const config = {
    model: "local/model",
    small_model: "local/model",
    provider: {
      local: {
        npm: "@ai-sdk/openai-compatible",
        options: { baseURL: `${server.url}v1`, apiKey: "test" },
        models: { model: { name: "Local model", limit: { context: 8192, output: 1024 } } },
      },
    },
  }
  const child = cli(tmp.path, ["run", "--format", "json", "Say hello"], config)
  const [output, error, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  expect(code, error).toBe(0)
  expect(output).toContain("Local runtime works")
  const events = output
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
  const id = events.find((event) => event.sessionID)?.sessionID
  expect(id).toBeDefined()

  const exported = cli(tmp.path, ["export", id], config)
  const json = await new Response(exported.stdout).json()
  expect(await exported.exited).toBe(0)
  expect(json.info.id).toBe(id)
  expect(
    json.messages.some((message: { parts: Array<{ text?: string }> }) =>
      message.parts.some((part) => part.text === "Local runtime works"),
    ),
  ).toBe(true)
}, 30000)
