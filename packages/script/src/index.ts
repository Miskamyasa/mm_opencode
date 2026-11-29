import pkg from "../../../packages/opencode/package.json"

export const Script = {
  channel: process.env.OPENCODE_CHANNEL ?? "local",
  version: process.env.OPENCODE_VERSION ?? pkg.version,
}
