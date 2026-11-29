import { expect, test } from "bun:test"
import { Rpc } from "../../src/util/rpc"

function worker(source: string) {
  return new Worker(
    URL.createObjectURL(
      new Blob(
        [`import { Rpc } from ${JSON.stringify(new URL("../../src/util/rpc.ts", import.meta.url).href)}\n`, source],
        { type: "application/javascript" },
      ),
    ),
  )
}

test("RPC propagates errors and continues handling requests", async () => {
  const target = worker(
    `Rpc.listen({ echo: (value) => value, broken: () => { throw Object.assign(new Error("Invalid configuration"), { name: "ConfigInvalidError", data: { path: "test.json" } }) } })`,
  )
  const client = Rpc.client<{ echo: (input: string) => string; broken: () => void }>(target)
  try {
    await expect(client.call("broken", undefined)).rejects.toMatchObject({
      name: "ConfigInvalidError",
      message: "Invalid configuration",
      data: { path: "test.json" },
    })
    expect(await client.call("echo", "ready")).toBe("ready")
  } finally {
    target.terminate()
  }
})

test("worker failure rejects pending and subsequent RPC calls", async () => {
  const target = worker(`Rpc.listen({ wait: () => new Promise(() => {}) })`)
  const client = Rpc.client<{ wait: () => void }>(target)
  try {
    const pending = client.call("wait", undefined)
    client.fail(new Error("Worker stopped"))
    await expect(pending).rejects.toThrow("Worker stopped")
    await expect(client.call("wait", undefined)).rejects.toThrow("Worker stopped")
  } finally {
    target.terminate()
  }
})
