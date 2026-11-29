import z from "zod"
import fuzzysort from "fuzzysort"
import { Config } from "../config/config"
import { clone, mapValues, mergeDeep, omit, pickBy, sortBy } from "remeda"
import { NoSuchModelError } from "ai"
import { Log } from "../util/log"
import { Plugin } from "../plugin"
import { ModelsDev } from "./models"
import { NamedError } from "@opencode-ai/util/error"
import { Auth } from "../auth"
import { Env } from "../env"
import { Instance } from "../project/instance"
import { Flag } from "../flag/flag"
import type { LanguageModelV2 } from "@ai-sdk/provider"
import { ProviderTransform } from "./transform"
import { ProviderID } from "./id"
import { ProviderSDK } from "./sdk"
import { OPENAI_COMPATIBLE } from "./options"

export namespace Provider {
  const log = Log.create({ service: "provider" })

  export const Model = z
    .object({
      id: z.string(),
      providerID: z.string(),
      api: z.object({
        id: z.string(),
        url: z.string(),
        npm: z.string(),
      }),
      name: z.string(),
      family: z.string().optional(),
      capabilities: z.object({
        temperature: z.boolean(),
        reasoning: z.boolean(),
        attachment: z.boolean(),
        toolcall: z.boolean(),
        input: z.object({
          text: z.boolean(),
          audio: z.boolean(),
          image: z.boolean(),
          video: z.boolean(),
          pdf: z.boolean(),
        }),
        output: z.object({
          text: z.boolean(),
          audio: z.boolean(),
          image: z.boolean(),
          video: z.boolean(),
          pdf: z.boolean(),
        }),
        interleaved: z.union([
          z.boolean(),
          z.object({
            field: z.enum(["reasoning_content", "reasoning_details"]),
          }),
        ]),
      }),
      cost: z.object({
        input: z.number(),
        output: z.number(),
        cache: z.object({
          read: z.number(),
          write: z.number(),
        }),
        experimentalOver200K: z
          .object({
            input: z.number(),
            output: z.number(),
            cache: z.object({
              read: z.number(),
              write: z.number(),
            }),
          })
          .optional(),
      }),
      limit: z.object({
        context: z.number(),
        input: z.number().optional(),
        output: z.number(),
      }),
      status: z.enum(["alpha", "beta", "deprecated", "active"]),
      options: z.record(z.string(), z.any()),
      headers: z.record(z.string(), z.string()),
      release_date: z.string(),
      variants: z.record(z.string(), z.record(z.string(), z.any())).optional(),
    })
    .meta({
      ref: "Model",
    })
  export type Model = z.infer<typeof Model>

  export const Info = z
    .object({
      id: z.string(),
      name: z.string(),
      source: z.enum(["env", "config", "custom", "api"]),
      env: z.string().array(),
      key: z.string().optional(),
      options: z.record(z.string(), z.any()),
      models: z.record(z.string(), Model),
    })
    .meta({
      ref: "Provider",
    })
  export type Info = z.infer<typeof Info>

  function modalities(
    values: NonNullable<ModelsDev.Model["modalities"]>["input"] | undefined,
    existing?: Model["capabilities"]["input"],
    text = false,
  ) {
    return {
      text: values?.includes("text") ?? existing?.text ?? text,
      audio: values?.includes("audio") ?? existing?.audio ?? false,
      image: values?.includes("image") ?? existing?.image ?? false,
      video: values?.includes("video") ?? existing?.video ?? false,
      pdf: values?.includes("pdf") ?? existing?.pdf ?? false,
    }
  }

  function fromModel(input: {
    provider: Pick<ModelsDev.Provider, "id" | "api" | "npm">
    id: string
    model: Partial<ModelsDev.Model>
    existing?: Model
    catalog?: boolean
  }): Model {
    const provider = input.provider
    const model = input.model
    const existing = input.existing
    const result: Model = {
      id: input.id,
      providerID: provider.id,
      name: model.name ?? (model.id && model.id !== input.id ? input.id : (existing?.name ?? input.id)),
      family: model.family ?? existing?.family ?? (input.catalog ? undefined : ""),
      api: {
        id: model.id ?? existing?.api.id ?? input.id,
        url: model.provider?.api ?? provider.api ?? existing?.api.url ?? "",
        npm: model.provider?.npm ?? provider.npm ?? existing?.api.npm ?? OPENAI_COMPATIBLE,
      },
      status: model.status ?? existing?.status ?? "active",
      headers: mergeDeep(existing?.headers ?? {}, model.headers ?? {}),
      options: mergeDeep(existing?.options ?? {}, model.options ?? {}),
      cost: {
        input: model.cost?.input ?? existing?.cost.input ?? 0,
        output: model.cost?.output ?? existing?.cost.output ?? 0,
        cache: {
          read: model.cost?.cache_read ?? existing?.cost.cache.read ?? 0,
          write: model.cost?.cache_write ?? existing?.cost.cache.write ?? 0,
        },
        ...(input.catalog && model.cost?.context_over_200k
          ? {
              experimentalOver200K: {
                input: model.cost.context_over_200k.input,
                output: model.cost.context_over_200k.output,
                cache: {
                  read: model.cost.context_over_200k.cache_read ?? 0,
                  write: model.cost.context_over_200k.cache_write ?? 0,
                },
              },
            }
          : {}),
      },
      limit: {
        context: model.limit?.context ?? existing?.limit.context ?? 0,
        ...(input.catalog ? { input: model.limit?.input } : {}),
        output: model.limit?.output ?? existing?.limit.output ?? 0,
      },
      capabilities: {
        temperature: model.temperature ?? existing?.capabilities.temperature ?? false,
        reasoning: model.reasoning ?? existing?.capabilities.reasoning ?? false,
        attachment: model.attachment ?? existing?.capabilities.attachment ?? false,
        toolcall: model.tool_call ?? existing?.capabilities.toolcall ?? !input.catalog,
        input: modalities(model.modalities?.input, existing?.capabilities.input, !input.catalog),
        output: modalities(model.modalities?.output, existing?.capabilities.output, !input.catalog),
        interleaved: model.interleaved ?? existing?.capabilities.interleaved ?? false,
      },
      release_date: model.release_date ?? existing?.release_date ?? "",
      variants: {},
    }
    return { ...result, variants: ProviderTransform.variants(result) }
  }

  export function fromModelsDevProvider(provider: ModelsDev.Provider): Info {
    return {
      id: provider.id,
      source: "custom",
      name: provider.name,
      env: provider.env ?? [],
      options: {},
      models: mapValues(provider.models, (model) => fromModel({ provider, id: model.id, model, catalog: true })),
    }
  }

  const state = Instance.state(async () => {
    using _ = log.time("state")
    const config = await Config.get()
    const modelsDev = await ModelsDev.get(Object.keys(config.provider ?? {}))
    const database = mapValues(modelsDev, fromModelsDevProvider)
    const disabled = new Set(config.disabled_providers ?? [])
    const enabled = config.enabled_providers ? new Set(config.enabled_providers) : undefined
    const allowed = (id: string) =>
      ProviderID.allowed(id, config.provider) && !disabled.has(id) && (!enabled || enabled.has(id))
    const providers: Record<string, Info> = {}
    const languages = new Map<string, LanguageModelV2>()
    const sdk = new Map<string, (id: string) => LanguageModelV2>()
    const configProviders = Object.entries(config.provider ?? {}).filter(([id]) => allowed(id))

    function activate(id: string, patch: Partial<Pick<Info, "source" | "key" | "env" | "name" | "options">>) {
      const existing = providers[id] ?? database[id]
      if (!existing) return
      providers[id] = { ...existing, ...patch, options: mergeDeep(existing.options, patch.options ?? {}) }
    }

    for (const [providerID, provider] of configProviders) {
      const existing = database[providerID]
      const parsed: Info = {
        id: providerID,
        name: provider.name ?? existing?.name ?? providerID,
        env: provider.env ?? existing?.env ?? [],
        options: mergeDeep(existing?.options ?? {}, provider.options ?? {}),
        source: "config",
        models: clone(existing?.models ?? {}),
      }

      for (const [modelID, model] of Object.entries(provider.models ?? {})) {
        const existingModel = parsed.models[model.id ?? modelID]
        parsed.models[modelID] = fromModel({
          provider: {
            id: providerID,
            npm: provider.npm ?? existingModel?.api.npm ?? modelsDev[providerID]?.npm,
            api: provider.api ?? existingModel?.api.url ?? modelsDev[providerID]?.api,
          },
          id: modelID,
          model,
          existing: existingModel,
        })
      }
      // Custom providers always use the OpenAI-compatible adapter, so catalog
      // adapter choices must not leak into their models.
      const custom = !ProviderID.builtin.has(providerID)
      for (const [modelID, model] of Object.entries(parsed.models)) {
        const npm = provider.models?.[modelID]?.provider?.npm
        if (custom) model.api.npm = npm ?? provider.npm ?? OPENAI_COMPATIBLE
        else if (provider.npm && !npm) model.api.npm = provider.npm
        if (provider.api && !provider.models?.[modelID]?.provider?.api) model.api.url = provider.api
      }
      database[providerID] = parsed
    }

    const env = Env.all()
    for (const [providerID, provider] of Object.entries(database)) {
      if (!allowed(providerID)) continue
      const apiKey = provider.env.map((item) => env[item]).find(Boolean)
      if (!apiKey) continue
      activate(providerID, {
        source: "env",
        key: provider.env.length === 1 ? apiKey : undefined,
      })
    }

    for (const [providerID, provider] of Object.entries(await Auth.all())) {
      if (!allowed(providerID) || provider.type !== "api") continue
      activate(providerID, { source: "api", key: provider.key })
    }

    for (const plugin of await Plugin.list()) {
      if (!plugin.auth || !allowed(plugin.auth.provider) || !plugin.auth.loader) continue
      const providerID = plugin.auth.provider
      const data = database[providerID]
      if (!data || !(await Auth.get(providerID))) continue
      const options =
        (await plugin.auth.loader(async () => {
          const auth = await Auth.get(providerID)
          if (!auth) throw new Error(`Credentials are no longer available for ${providerID}.`)
          return auth
        }, data)) ?? {}
      activate(providerID, providers[providerID] ? { options } : { source: "custom", options })
    }

    for (const [providerID, provider] of configProviders) {
      const partial: Partial<Pick<Info, "source" | "env" | "name" | "options">> = { source: "config" }
      if (provider.env) partial.env = provider.env
      if (provider.name) partial.name = provider.name
      if (provider.options) partial.options = provider.options
      activate(providerID, partial)
    }

    for (const [providerID, provider] of Object.entries(providers)) {
      if (providerID === "anthropic") {
        provider.options.headers = {
          "anthropic-beta":
            "claude-code-20250219,interleaved-thinking-2025-05-14,fine-grained-tool-streaming-2025-05-14",
          ...provider.options.headers,
        }
      }
      const configProvider = config.provider?.[providerID]
      for (const [modelID, model] of Object.entries(provider.models)) {
        model.api.id = model.api.id ?? model.id ?? modelID
        if (
          modelID === "gpt-5-chat-latest" ||
          (model.status === "alpha" && !Flag.OPENCODE_ENABLE_EXPERIMENTAL_MODELS) ||
          model.status === "deprecated" ||
          configProvider?.blacklist?.includes(modelID) ||
          (configProvider?.whitelist && !configProvider.whitelist.includes(modelID))
        ) {
          delete provider.models[modelID]
          continue
        }
        const variants = mergeDeep(ProviderTransform.variants(model), configProvider?.models?.[modelID]?.variants ?? {})
        model.variants = mapValues(
          pickBy(variants, (v) => !v.disabled),
          (v) => omit(v, ["disabled"]),
        )
      }
      if (Object.keys(provider.models).length === 0) {
        delete providers[providerID]
        continue
      }
      log.info("found", { providerID })
    }

    return { models: languages, providers, sdk }
  })

  export async function list() {
    return state().then((state) => state.providers)
  }

  async function getSDK(model: Model) {
    try {
      using _ = log.time("getSDK", { providerID: model.providerID })
      const s = await state()
      const provider = s.providers[model.providerID]
      const options = { ...provider.options }
      if (model.api.npm === "@ai-sdk/openai-compatible" && options.includeUsage !== false) options.includeUsage = true
      if (!options.baseURL && model.api.url) options.baseURL = model.api.url
      if (options.apiKey === undefined && provider.key) options.apiKey = provider.key
      options.headers = { ...options.headers, ...model.headers }
      const key = JSON.stringify({ providerID: model.providerID, npm: model.api.npm, options })
      const existing = s.sdk.get(key)
      if (existing) return existing

      const load = ProviderSDK.create({ npm: model.api.npm, id: model.providerID, options })
      s.sdk.set(key, load)
      return load
    } catch (e) {
      throw new InitError({ providerID: model.providerID }, { cause: e })
    }
  }

  export async function getProvider(providerID: string) {
    return state().then((s) => s.providers[providerID])
  }

  export async function getModel(providerID: string, modelID: string) {
    const s = await state()
    const provider = s.providers[providerID]
    if (!provider) {
      const matches = fuzzysort.go(providerID, Object.keys(s.providers), { limit: 3, threshold: -10000 })
      throw new ModelNotFoundError({ providerID, modelID, suggestions: matches.map((m) => m.target) })
    }
    const info = provider.models[modelID]
    if (!info) {
      const matches = fuzzysort.go(modelID, Object.keys(provider.models), { limit: 3, threshold: -10000 })
      throw new ModelNotFoundError({ providerID, modelID, suggestions: matches.map((m) => m.target) })
    }
    return info
  }

  export async function getLanguage(model: Model): Promise<LanguageModelV2> {
    const s = await state()
    const key = `${model.providerID}/${model.id}`
    const existing = s.models.get(key)
    if (existing) return existing
    const load = await getSDK(model)
    try {
      const language = load(model.api.id)
      s.models.set(key, language)
      return language
    } catch (e) {
      if (e instanceof NoSuchModelError)
        throw new ModelNotFoundError({ modelID: model.id, providerID: model.providerID }, { cause: e })
      throw e
    }
  }

  export async function closest(providerID: string, query: string[]) {
    const provider = await getProvider(providerID)
    if (!provider) return undefined
    for (const item of query) {
      const modelID = Object.keys(provider.models).find((id) => id.includes(item))
      if (modelID) return { providerID, modelID }
    }
  }

  export async function getSmallModel(providerID: string) {
    const cfg = await Config.get()
    if (cfg.small_model) {
      const parsed = parseModel(cfg.small_model)
      return getModel(parsed.providerID, parsed.modelID)
    }
    const match = await closest(providerID, [
      "claude-haiku-4-5",
      "claude-haiku-4.5",
      "3-5-haiku",
      "3.5-haiku",
      "gemini-3-flash",
      "gemini-2.5-flash",
      "gpt-5-nano",
    ])
    if (match) return getModel(match.providerID, match.modelID)
    return undefined
  }

  const priority = ["gpt-5", "claude-sonnet-4", "gemini-3-pro"]
  export function sort(models: Model[]) {
    return sortBy(
      models,
      [(model) => priority.findIndex((filter) => model.id.includes(filter)), "desc"],
      [(model) => (model.id.includes("latest") ? 0 : 1), "asc"],
      [(model) => model.id, "desc"],
    )
  }

  export async function defaultModel() {
    const cfg = await Config.get()
    if (cfg.model) return parseModel(cfg.model)
    const provider = await list()
      .then((val) => Object.values(val))
      .then((x) => x.find((p) => !cfg.provider || Object.keys(cfg.provider).includes(p.id)))
    if (!provider) throw new Error("no providers found")
    const [model] = sort(Object.values(provider.models))
    if (!model) throw new Error("no models found")
    return { providerID: provider.id, modelID: model.id }
  }

  export function parseModel(model: string) {
    const [providerID, ...rest] = model.split("/")
    return { providerID, modelID: rest.join("/") }
  }

  export const ModelNotFoundError = NamedError.create(
    "ProviderModelNotFoundError",
    z.object({ providerID: z.string(), modelID: z.string(), suggestions: z.array(z.string()).optional() }),
  )
  export const InitError = NamedError.create("ProviderInitError", z.object({ providerID: z.string() }))
}
