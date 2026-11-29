import path from "path"
import fs from "fs/promises"
import { Global } from "../global"
import { Lock } from "../util/lock"
import { NamedError } from "@opencode-ai/util/error"
import z from "zod"

export namespace Storage {
  const dir = path.join(Global.Path.data, "storage")

  export const NotFoundError = NamedError.create("NotFoundError", z.object({ message: z.string() }))

  export async function remove(key: string[]) {
    const target = path.join(dir, ...key) + ".json"
    return withErrorHandling(async () => {
      await fs.unlink(target).catch(() => {})
    })
  }

  export async function read<T>(key: string[]) {
    const target = path.join(dir, ...key) + ".json"
    return withErrorHandling(async () => {
      using _ = await Lock.read(target)
      return (await Bun.file(target).json()) as T
    })
  }

  export async function update<T>(key: string[], fn: (draft: T) => void) {
    const target = path.join(dir, ...key) + ".json"
    return withErrorHandling(async () => {
      using _ = await Lock.write(target)
      const content = await Bun.file(target).json()
      fn(content)
      await Bun.write(target, JSON.stringify(content, null, 2))
      return content as T
    })
  }

  export async function write<T>(key: string[], content: T) {
    const target = path.join(dir, ...key) + ".json"
    return withErrorHandling(async () => {
      using _ = await Lock.write(target)
      await Bun.write(target, JSON.stringify(content, null, 2))
    })
  }

  async function withErrorHandling<T>(body: () => Promise<T>) {
    return body().catch((error) => {
      if (!(error instanceof Error)) throw error
      const errno = error as NodeJS.ErrnoException
      if (errno.code === "ENOENT") throw new NotFoundError({ message: `Resource not found: ${errno.path}` })
      throw error
    })
  }

  const glob = new Bun.Glob("**/*")
  export async function list(prefix: string[]) {
    return Array.fromAsync(glob.scan({ cwd: path.join(dir, ...prefix), onlyFiles: true }))
      .then((results) => results.map((item) => [...prefix, ...item.slice(0, -5).split(path.sep)]).sort())
      .catch(() => [])
  }
}
