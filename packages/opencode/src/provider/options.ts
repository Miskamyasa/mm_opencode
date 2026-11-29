import z from "zod"

export type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

// The only adapter supported for custom providers.
export const OPENAI_COMPATIBLE = "@ai-sdk/openai-compatible"

export const ProviderOptions = z
  .object({
    apiKey: z.string().optional(),
    baseURL: z.string().optional(),
    headers: z.record(z.string(), z.string()).optional(),
    includeUsage: z.boolean().optional(),
    timeout: z
      .union([
        z
          .number()
          .int()
          .positive()
          .describe(
            "Timeout in milliseconds for requests to this provider. Default is 300000 (5 minutes). Set to false to disable timeout.",
          ),
        z.literal(false).describe("Disable timeout for this provider entirely."),
      ])
      .optional(),
  })
  .catchall(z.any())
