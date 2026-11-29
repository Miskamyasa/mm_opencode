import { expect, test } from "bun:test"
import { ImportCommand } from "../../src/cli/cmd/import"
import { Instance } from "../../src/project/instance"
import { Session } from "../../src/session"
import { tmpdir } from "../fixture/fixture"
import path from "path"

test("imports local JSON sessions", async () => {
  await using tmp = await tmpdir()
  const session = await Instance.provide({ directory: tmp.path, fn: () => Session.create({ title: "Import test" }) })
  const file = path.join(tmp.path, "session.json")
  await Bun.write(file, JSON.stringify({ info: session, messages: [] }))
  await Instance.provide({ directory: tmp.path, fn: () => Session.remove(session.id) })
  const cwd = process.cwd()
  process.chdir(tmp.path)
  try {
    await ImportCommand.handler({ file, _: [], $0: "opencode" })
    await Instance.provide({
      directory: tmp.path,
      fn: async () => {
        expect((await Session.get(session.id)).title).toBe("Import test")
        await Session.remove(session.id)
      },
    })
  } finally {
    process.chdir(cwd)
  }
})
