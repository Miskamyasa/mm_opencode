import z from "zod"
import path from "path"
import { createHash } from "node:crypto"
import { Storage } from "../storage/storage"
import { Log } from "../util/log"
import { Flag } from "@/flag/flag"
import { fn } from "@opencode-ai/util/fn"
import { BusEvent } from "@/bus/bus-event"
import { GlobalBus } from "@/bus/global"

export namespace Project {
  const log = Log.create({ service: "project" })
  export const Info = z
    .object({
      id: z.string(),
      worktree: z.string(),
      name: z.string().optional(),
      icon: z
        .object({ url: z.string().optional(), override: z.string().optional(), color: z.string().optional() })
        .optional(),
      time: z.object({ created: z.number(), updated: z.number(), initialized: z.number().optional() }),
    })
    .meta({ ref: "Project" })
  export type Info = z.infer<typeof Info>

  export const Event = { Updated: BusEvent.define("project.updated", Info) }

  export async function fromDirectory(directory: string) {
    const sandbox = path.resolve(directory)
    const id = createHash("sha256").update(sandbox).digest("hex")
    log.info("fromDirectory", { directory: sandbox })
    const existing = await Storage.read<Info>(["project", id]).catch(() => undefined)
    const project: Info = {
      ...existing,
      id,
      worktree: sandbox,
      time: { ...existing?.time, created: existing?.time.created ?? Date.now(), updated: Date.now() },
    }
    await Storage.write(["project", id], project)
    if (Flag.OPENCODE_EXPERIMENTAL_ICON_DISCOVERY) void discover(project)
    GlobalBus.emit("event", { payload: { type: Event.Updated.type, properties: project } })
    return { project, sandbox }
  }

  export async function discover(input: Info) {
    if (input.icon?.override || input.icon?.url) return
    const glob = new Bun.Glob("**/{favicon}.{ico,png,svg,jpg,jpeg,webp}")
    const matches = await Array.fromAsync(
      glob.scan({ cwd: input.worktree, absolute: true, onlyFiles: true, followSymlinks: false, dot: false }),
    )
    const shortest = matches.sort((a, b) => a.length - b.length)[0]
    if (!shortest) return
    const file = Bun.file(shortest)
    const buffer = await file.arrayBuffer()
    await update({
      projectID: input.id,
      icon: { url: `data:${file.type || "image/png"};base64,${Buffer.from(buffer).toString("base64")}` },
    })
  }

  export async function setInitialized(projectID: string) {
    await Storage.update<Info>(["project", projectID], (draft) => {
      draft.time.initialized = Date.now()
    })
  }

  export async function list() {
    const keys = await Storage.list(["project"])
    const projects = await Promise.all(keys.map((key) => Storage.read<Info>(key)))
    return projects.filter(
      (project) => project.id === createHash("sha256").update(path.resolve(project.worktree)).digest("hex"),
    )
  }

  export const update = fn(
    z.object({ projectID: z.string(), name: z.string().optional(), icon: Info.shape.icon.optional() }).strict(),
    async (input) => {
      const result = await Storage.update<Info>(["project", input.projectID], (draft) => {
        if (input.name !== undefined) draft.name = input.name
        if (input.icon !== undefined) {
          draft.icon = { ...draft.icon }
          if (input.icon.url !== undefined) draft.icon.url = input.icon.url
          if (input.icon.override !== undefined) draft.icon.override = input.icon.override || undefined
          if (input.icon.color !== undefined) draft.icon.color = input.icon.color
        }
        draft.time.updated = Date.now()
      })
      GlobalBus.emit("event", { payload: { type: Event.Updated.type, properties: result } })
      return result
    },
  )
}
