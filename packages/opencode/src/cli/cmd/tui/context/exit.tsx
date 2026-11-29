import { createSimpleContext } from "./helper"
type Exit = ((reason?: unknown) => Promise<void>) & {
  message: {
    set: (value?: string) => () => void
    clear: () => void
    get: () => string | undefined
  }
}

export const { use: useExit, provider: ExitProvider } = createSimpleContext({
  name: "Exit",
  init: (input: { onExit?: (reason?: unknown) => Promise<void> }) => {
    let message: string | undefined
    const store = {
      set: (value?: string) => {
        const prev = message
        message = value
        return () => {
          message = prev
        }
      },
      clear: () => {
        message = undefined
      },
      get: () => message,
    }
    const exit: Exit = Object.assign(
      async (reason?: unknown) => {
        await input.onExit?.(reason)
        if (reason) return
        const text = store.get()
        if (text) process.stdout.write(text + "\n")
      },
      {
        message: store,
      },
    )
    return exit
  },
})
