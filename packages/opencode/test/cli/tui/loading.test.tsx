import { expect, test } from "bun:test"
import { testRender } from "@opentui/solid"
import { createSignal } from "solid-js"
import { createSimpleContext } from "../../../src/cli/cmd/tui/context/helper"

test("context initialization shows loading feedback until ready", async () => {
  const [ready, setReady] = createSignal(false)
  const context = createSimpleContext({
    name: "Sync",
    init: () => ({
      get ready() {
        return ready()
      },
    }),
  })
  const app = await testRender(
    () => (
      <context.provider>
        <text>Ready</text>
      </context.provider>
    ),
    { width: 50, height: 5 },
  )
  try {
    await app.renderOnce()
    expect(app.captureCharFrame()).toContain("Loading sync")
    setReady(true)
    await app.renderOnce()
    expect(app.captureCharFrame()).toContain("Ready")
    expect(app.captureCharFrame()).not.toContain("Loading sync")
  } finally {
    app.renderer.destroy()
  }
})
