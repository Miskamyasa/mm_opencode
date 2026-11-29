import path from "path"
import { $ } from "bun"
import { Flag } from "../flag/flag"

declare global {
  const OPENCODE_VERSION: string
  const OPENCODE_CHANNEL: string
}

export namespace Installation {
  export type Method = Awaited<ReturnType<typeof method>>

  export function isPreview() {
    return CHANNEL !== "latest"
  }

  export function isLocal() {
    return CHANNEL === "local"
  }

  export async function method() {
    if (process.execPath.includes(path.join(".opencode", "bin"))) return "curl"
    if (process.execPath.includes(path.join(".local", "bin"))) return "curl"
    const exec = process.execPath.toLowerCase()
    const checks = [
      { name: "npm" as const, command: () => $`npm list -g --depth=0`.throws(false).quiet().text() },
      { name: "yarn" as const, command: () => $`yarn global list`.throws(false).quiet().text() },
      { name: "pnpm" as const, command: () => $`pnpm list -g --depth=0`.throws(false).quiet().text() },
      { name: "bun" as const, command: () => $`bun pm ls -g`.throws(false).quiet().text() },
      { name: "brew" as const, command: () => $`brew list --formula opencode`.throws(false).quiet().text() },
      { name: "scoop" as const, command: () => $`scoop list opencode`.throws(false).quiet().text() },
      { name: "choco" as const, command: () => $`choco list --limit-output opencode`.throws(false).quiet().text() },
    ]
    checks.sort((a, b) => Number(exec.includes(b.name)) - Number(exec.includes(a.name)))
    for (const check of checks) {
      const output = await check.command()
      const name = ["brew", "choco", "scoop"].includes(check.name) ? "opencode" : "opencode-ai"
      if (output.includes(name)) return check.name
    }
    return "unknown"
  }

  export const VERSION = typeof OPENCODE_VERSION === "string" ? OPENCODE_VERSION : "local"
  export const CHANNEL = typeof OPENCODE_CHANNEL === "string" ? OPENCODE_CHANNEL : "local"
  export const USER_AGENT = `opencode/${CHANNEL}/${VERSION}/${Flag.OPENCODE_CLIENT}`
}
