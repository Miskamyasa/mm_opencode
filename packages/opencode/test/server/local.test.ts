import { describe, expect, test } from "bun:test"
import { Server } from "../../src/server/server"
import { Session } from "../../src/session"
import { Instance } from "../../src/project/instance"
import { Config } from "../../src/config/config"
import { Auth } from "../../src/auth"
import { ModelsDev } from "../../src/provider/models"
import { Provider } from "../../src/provider/provider"
import { createOpencodeClient } from "@opencode-ai/sdk/v2"
import { createOpencodeClient as legacy } from "@opencode-ai/sdk"
import { tmpdir } from "../fixture/fixture"
import { Identifier } from "../../src/id/id"

describe("local runtime", () => {
  test("both SDK clients use the internal API without a listener", async () => {
    await using tmp = await tmpdir()
    await Instance.provide({
      directory: tmp.path,
      fn: async () => {
        const fetcher = ((input: RequestInfo | URL, init?: RequestInit) =>
          Server.App().fetch(new Request(input, init))) as typeof fetch
        const options = { baseUrl: Server.url().toString(), fetch: fetcher, directory: tmp.path }
        const client = createOpencodeClient(options)
        const first = await client.session.create({ title: "Local session" })
        expect(first.data?.title).toBe("Local session")
        const second = await legacy(options).session.get({ path: { sessionID: first.data!.id } })
        expect(second.data?.id).toBe(first.data!.id)
        expect((await client.session.list()).data?.some((item) => item.id === first.data!.id)).toBe(true)
        await client.session.delete({ sessionID: first.data!.id })
      },
    })
    expect("listen" in Server).toBe(false)
  })

  test("removed share endpoints return local 404 without changing the session", async () => {
    await using tmp = await tmpdir()
    await Instance.provide({
      directory: tmp.path,
      fn: async () => {
        const session = await Session.create({ title: "Private session" })
        for (const method of ["POST", "DELETE"]) {
          const response = await Server.App().request(`/session/${session.id}/share`, { method })
          expect(response.status, await response.clone().text()).toBe(404)
          expect(await response.json()).toEqual({ error: "Not found" })
        }
        expect(await Session.get(session.id)).toEqual(session)
        await Session.remove(session.id)
      },
    })
  })

  test("Zen summarization rejects before changing messages or revert state", async () => {
    await using tmp = await tmpdir()
    await Instance.provide({
      directory: tmp.path,
      fn: async () => {
        const session = await Session.create({})
        const message = await Session.updateMessage({
          id: Identifier.ascending("message"),
          sessionID: session.id,
          role: "user",
          agent: "build",
          model: { providerID: "openai", modelID: "gpt-5" },
          time: { created: Date.now() },
        })
        await Session.updatePart({
          id: Identifier.ascending("part"),
          sessionID: session.id,
          messageID: message.id,
          type: "text",
          text: "Keep this message",
        })
        for (const revert of [undefined, { messageID: message.id }]) {
          await Session.update(session.id, (draft) => {
            draft.revert = revert
          })
          const before = await Session.get(session.id)
          const messages = await Session.messages({ sessionID: session.id })
          const response = await Server.App().request(`/session/${session.id}/summarize`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ providerID: "opencode", modelID: "gpt-5" }),
          })
          expect(response.status).toBe(400)
          expect(await Session.get(session.id)).toEqual(before)
          expect(await Session.messages({ sessionID: session.id })).toEqual(messages)
        }
        await Session.remove(session.id)
      },
    })
  })

  test("removed configuration fails validation", () => {
    for (const config of [
      { server: { port: 4096 } },
      { share: "disabled" },
      { autoshare: false },
      { enterprise: { url: "https://example.com" } },
      { autoupdate: false },
      { keybinds: { session_share: "none" } },
      { keybinds: { session_unshare: "none" } },
      { provider: { opencode: {} } },
      { model: "opencode/gpt-5" },
      { small_model: "opencode/gpt-5-nano" },
    ]) {
      expect(Config.Info.safeParse(config).success).toBe(false)
    }
    expect(Config.Info.safeParse({ provider: { custom: { options: { apiKey: "test" } } } }).success).toBe(true)
  })

  test("internal API rejects removed configuration and Zen credentials", async () => {
    await using tmp = await tmpdir()
    await Instance.provide({
      directory: tmp.path,
      fn: async () => {
        const app = Server.App()
        for (const config of [{ share: "auto" }, { server: {} }, { provider: { opencode: {} } }]) {
          const response = await app.request("/config", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(config),
          })
          expect(response.status, await response.clone().text()).toBe(400)
        }
        const response = await app.request("/auth/opencode", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "api", key: "removed" }),
        })
        expect(response.status).toBe(400)
        expect(await Auth.get("opencode")).toBeUndefined()
        const session = await Session.create({})
        const prompt = await app.request(`/session/${session.id}/message`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: { providerID: "opencode", modelID: "gpt-5" }, parts: [] }),
        })
        expect(prompt.status).toBe(400)
        await Session.remove(session.id)
        expect((await ModelsDev.get()).opencode).toBeUndefined()
        await expect(Provider.getModel("opencode", "gpt-5")).rejects.toBeDefined()
      },
    })
  })
})
