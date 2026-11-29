import z from "zod"
import { createAnthropic } from "@ai-sdk/anthropic"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import type { LanguageModelV2 } from "@ai-sdk/provider"
import { BunProc } from "../bun"

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

const options = z
  .object({
    baseURL: z.string().optional(),
    apiKey: z.string().optional(),
    headers: z.record(z.string(), z.string()).optional(),
    fetch: z.custom<Fetch>((value) => typeof value === "function").optional(),
    timeout: z.union([z.number().positive(), z.literal(false)]).optional(),
    includeUsage: z.boolean().optional(),
  })
  .catchall(z.unknown())

const language = z.custom<LanguageModelV2>((value) => {
  if (!value || typeof value !== "object") return false
  return (
    "specificationVersion" in value &&
    value.specificationVersion === "v2" &&
    "provider" in value &&
    typeof value.provider === "string" &&
    "modelId" in value &&
    typeof value.modelId === "string" &&
    "supportedUrls" in value &&
    value.supportedUrls !== null &&
    typeof value.supportedUrls === "object" &&
    "doGenerate" in value &&
    typeof value.doGenerate === "function" &&
    "doStream" in value &&
    typeof value.doStream === "function"
  )
}, "The provider SDK did not return an AI SDK v2 language model.")

function transport(npm: string, settings: z.infer<typeof options>) {
  const wrapped: Fetch = async (input, init) => {
    const request = { ...init, timeout: false }
    if (settings.timeout !== undefined) {
      const signals = [
        request.signal,
        settings.timeout === false ? undefined : AbortSignal.timeout(settings.timeout),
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
    return (settings.fetch ?? fetch)(input, request)
  }
  return Object.assign(wrapped, { preconnect: fetch.preconnect })
}

export namespace ProviderSDK {
  export async function create(input: {
    npm: string
    id: string
    options: Record<string, unknown>
  }): Promise<(id: string) => LanguageModelV2> {
    const settings = options.parse(input.options)
    const config = { ...settings, name: input.id, fetch: transport(input.npm, settings) }
    if (input.npm === "@ai-sdk/openai") {
      const sdk = createOpenAI(config)
      return (id) => (input.id === "openai" ? sdk.responses(id) : sdk.languageModel(id))
    }
    if (input.npm === "@ai-sdk/anthropic") {
      const sdk = createAnthropic(config)
      return (id) => sdk.languageModel(id)
    }
    if (input.npm === "@ai-sdk/openai-compatible") {
      const sdk = createOpenAICompatible({ ...config, baseURL: settings.baseURL ?? "" })
      return (id) => sdk.languageModel(id)
    }

    const installed = input.npm.startsWith("file://") ? input.npm : await BunProc.install(input.npm, "latest")
    const mod: unknown = await import(installed)
    if (!mod || typeof mod !== "object") throw new Error(`Provider SDK ${input.npm} is not a module.`)
    const factory = Object.entries(mod).find(
      ([key, value]) => key.startsWith("create") && typeof value === "function",
    )?.[1]
    if (typeof factory !== "function") throw new Error(`Provider SDK ${input.npm} does not export a create function.`)
    const sdk: unknown = factory(config)
    if (
      !sdk ||
      (typeof sdk !== "object" && typeof sdk !== "function") ||
      !("languageModel" in sdk) ||
      typeof sdk.languageModel !== "function"
    ) {
      throw new Error(`Provider SDK ${input.npm} does not provide languageModel().`)
    }
    const method = sdk.languageModel
    return (id) => {
      const model: unknown = method.call(sdk, id)
      const parsed = language.safeParse(model)
      if (!parsed.success) {
        throw new Error(`Provider SDK ${input.npm} must return an AI SDK v2 language model.`)
      }
      return parsed.data
    }
  }
}
