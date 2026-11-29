import { Provider } from "@/provider/provider"
import { fn } from "@/util/fn"
import z from "zod"
import { Session } from "."
import { Log } from "@/util/log"
import { LLM } from "./llm"
import { Agent } from "@/agent/agent"

export namespace SessionSummary {
  const log = Log.create({ service: "session.summary" })

  export const summarize = fn(z.object({ sessionID: z.string(), messageID: z.string() }), async (input) => {
    const messages = await Session.messages({ sessionID: input.sessionID })
    const message = messages.find((item) => item.info.id === input.messageID)
    if (!message || message.info.role !== "user" || message.info.summary?.title) return
    const part = message.parts.find((part) => part.type === "text" && !part.synthetic)
    if (!part || part.type !== "text") return
    const agent = await Agent.get("title")
    if (!agent) return
    const user = message.info
    const stream = await LLM.stream({
      agent,
      user,
      tools: {},
      model: agent.model
        ? await Provider.getModel(agent.model.providerID, agent.model.modelID)
        : ((await Provider.getSmallModel(user.model.providerID)) ??
          (await Provider.getModel(user.model.providerID, user.model.modelID))),
      small: true,
      messages: [{ role: "user", content: `The following is the text to summarize:\n<text>\n${part.text}\n</text>` }],
      abort: new AbortController().signal,
      sessionID: user.sessionID,
      system: agent.prompt ? [agent.prompt] : [],
      retries: 3,
    })
    const title = await stream.text
    log.info("title", { title })
    user.summary = { ...user.summary, title }
    await Session.updateMessage(user)
  })
}
