import z from "zod"
import { createAnthropic } from "@ai-sdk/anthropic"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import type { LanguageModelV2 } from "@ai-sdk/provider"
import { ProviderOptions, type Fetch } from "./options"

const schema = ProviderOptions.extend({
  fetch: z.custom<Fetch>((value) => typeof value === "function").optional(),
})

function transport(npm: string, options: z.infer<typeof schema>) {
  const wrapped: Fetch = async (input, init) => {
    const request = { ...init, timeout: false }
    if (options.timeout !== undefined) {
      const signals = [
        request.signal,
        options.timeout === false ? undefined : AbortSignal.timeout(options.timeout),
      ].filter((signal): signal is AbortSignal => !!signal)
      request.signal = signals.length > 1 ? AbortSignal.any(signals) : signals[0]
    }
    // Responses item IDs can refer to data that is not stored by the API.
    if (npm === "@ai-sdk/openai" && typeof request.body === "string" && request.method === "POST") {
      const body: unknown = JSON.parse(request.body)
      if (body && typeof body === "object" && "input" in body && Array.isArray(body.input)) {
        for (const item of body.input) {
          if (item && typeof item === "object") delete item.id
        }
        request.body = JSON.stringify(body)
      }
    }
    return (options.fetch ?? fetch)(input, request)
  }
  return Object.assign(wrapped, { preconnect: fetch.preconnect })
}

export namespace ProviderSDK {
  export function create(input: {
    npm: string
    id: string
    options: Record<string, unknown>
  }): (id: string) => LanguageModelV2 {
    const options = schema.parse(input.options)
    const config = { ...options, name: input.id, fetch: transport(input.npm, options) }
    if (input.npm === "@ai-sdk/openai") {
      const sdk = createOpenAI(config)
      return (id) => (input.id === "openai" ? sdk.responses(id) : sdk.languageModel(id))
    }
    if (input.npm === "@ai-sdk/anthropic") {
      const sdk = createAnthropic(config)
      return (id) => sdk.languageModel(id)
    }
    if (input.npm === "@ai-sdk/openai-compatible") {
      const sdk = createOpenAICompatible({ ...config, baseURL: options.baseURL ?? "" })
      return (id) => sdk.languageModel(id)
    }

    throw new Error(
      `Provider SDK ${input.npm} is not supported. Set the provider npm to @ai-sdk/openai-compatible.`,
    )
  }
}
