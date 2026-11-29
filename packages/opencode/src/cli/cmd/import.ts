import type { Argv } from "yargs"
import type { Message, Part } from "@opencode-ai/sdk/v2"
import { Session } from "../../session"
import { cmd } from "./cmd"
import { bootstrap } from "../bootstrap"
import { Storage } from "../../storage/storage"
import { Instance } from "../../project/instance"
import { EOL } from "os"

export const ImportCommand = cmd({
  command: "import <file>",
  describe: "import session data from a JSON file",
  builder: (yargs: Argv) =>
    yargs.positional("file", {
      describe: "path to a JSON file",
      type: "string",
      demandOption: true,
    }),
  handler: async (args) => {
    await bootstrap(process.cwd(), async () => {
      const data:
        | {
            info: Session.Info
            messages: Array<{ info: Message; parts: Part[] }>
          }
        | undefined = await Bun.file(args.file)
        .json()
        .catch(() => undefined)
      if (!data) {
        process.stdout.write(`File not found: ${args.file}${EOL}`)
        return
      }

      await Storage.write(["session", Instance.project.id, data.info.id], data.info)
      for (const msg of data.messages) {
        await Storage.write(["message", data.info.id, msg.info.id], msg.info)
        for (const part of msg.parts) {
          await Storage.write(["part", msg.info.id, part.id], part)
        }
      }
      process.stdout.write(`Imported session: ${data.info.id}${EOL}`)
    })
  },
})
