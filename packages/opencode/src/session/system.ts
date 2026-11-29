import { Instance } from "../project/instance"

import PROMPT from "./prompt/system.txt"
import type { Provider } from "@/provider/provider"

export namespace SystemPrompt {
  export function build(input: (string | undefined)[] = []) {
    return [PROMPT.trim(), ...input].filter((item): item is string => !!item?.trim())
  }

  export async function environment(model: Provider.Model) {
    return [
      [
        `You are powered by the model named ${model.api.id}. The exact model ID is ${model.providerID}/${model.api.id}`,
        `Here is some useful information about the environment you are running in:`,
        `<env>`,
        `  Working directory: ${Instance.directory}`,
        `  Platform: ${process.platform}`,
        `  Today's date: ${new Date().toDateString()}`,
        `</env>`,
      ].join("\n"),
    ]
  }
}
