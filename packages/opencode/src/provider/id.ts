import z from "zod"

export namespace ProviderID {
  export const builtin = new Set(["openai", "anthropic", "ollama-cloud"])

  export function allowed(id: string, configured?: Record<string, unknown>) {
    return builtin.has(id) || Object.hasOwn(configured ?? {}, id)
  }

  export const schema = z.string()
}
