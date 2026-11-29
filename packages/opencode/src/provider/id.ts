import z from "zod"

export namespace ProviderID {
  export const removed = new Set(["opencode", "github-copilot", "github-copilot-enterprise", "gitlab"])
  export const schema = z
    .string()
    .refine((id) => !removed.has(id), "This provider has been removed. Select another provider.")
}
