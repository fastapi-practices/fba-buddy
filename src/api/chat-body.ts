import { activeLocalTools } from "@/features/mcp/local-mcp"
import { usePrefsStore } from "@/features/shell/prefs-store"
import { thinkingForApi } from "@/features/chat/thinking"
import { createRunAgentInput } from "@/api/run-agent-input"
import type { ResumeEntry } from "@ag-ui/core"
import type { ChatSendPayload, ForwardedProps } from "@/lib/types"

function omitUndefined(
  value: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    if (item !== undefined) {
      result[key] = item
    }
  }
  return result
}

export function toForwardedPropsApi(
  props: ForwardedProps
): Record<string, unknown> {
  const thinking = thinkingForApi(props.thinking)
  return omitUndefined({
    quote: props.quote,
    providerId: props.provider_id,
    modelId: props.model_id,
    thinking: thinking ?? undefined,
    mcpIds: props.mcp_ids,
    webSearch: props.web_search,
    generationType: "text",
    workspaceRef: props.workspace_ref ?? undefined,
    advisorModel: props.advisor_model,
    fileUnderstandingModel: props.file_understanding_model ?? undefined,
    cacheEnabled: props.cache_enabled ?? undefined,
    backgroundSubagentsEnabled: props.background_subagents_enabled ?? undefined,
    requestTimeout: props.request_timeout ?? undefined,
    runTimeout: props.run_timeout ?? undefined,
    compactionEnabled: props.compaction_enabled ?? undefined,
    compactionStrategy: props.compaction_strategy ?? undefined,
    compactionKeepMessages: props.compaction_keep_messages ?? undefined,
    compactionMaxMessages: props.compaction_max_messages ?? undefined,
    mcpApproveWrites: props.mcp_approve_writes,
    memoryEnabled: props.memory_enabled,
    toolPolicies: props.tool_policies,
    agentMode: props.agent_mode,
    maxTokens: props.max_tokens,
    temperature: props.temperature,
    topP: props.top_p,
    timeout: props.timeout,
    seed: props.seed,
    presencePenalty: props.presence_penalty,
    frequencyPenalty: props.frequency_penalty,
    logitBias: props.logit_bias,
    stopSequences: props.stop_sequences,
    extraBody: props.extra_body,
  })
}

function chatTools(
  props: ForwardedProps,
  tools: ChatSendPayload["tools"] = []
) {
  const available = tools.filter(
    (tool) => tool.name !== "local_shell" && !tool.name.startsWith("local_mcp_")
  )
  const desktop = typeof window !== "undefined" && window.buddyDesktop
  if (
    props.agent_mode === "work" &&
    desktop &&
    desktop.runLocalSandbox &&
    usePrefsStore.getState().localSandbox
  ) {
    available.push({
      name: "local_shell",
      description: "在桌面端授权的本地沙箱中执行命令",
      parameters: {
        type: "object",
        properties: { command: { type: "string", maxLength: 4096 } },
        required: ["command"],
      },
      metadata: { shell: desktop.platform === "win32" ? "powershell" : "sh" },
    })
  }
  if (desktop && desktop.localMcp) available.push(...activeLocalTools())
  return available
}

export function toChatCompletionBody(payload: ChatSendPayload) {
  const resume: ResumeEntry[] = Object.entries(
    payload.forwarded_props.deferred_approvals ?? {}
  ).map(([interruptId, approved]) => ({
    interruptId,
    status: "resolved",
    payload: { approved },
  }))
  return createRunAgentInput({
    threadId: payload.conversation_id,
    state: payload.state,
    tools: chatTools(payload.forwarded_props, payload.tools),
    context: payload.context,
    messages: payload.messages,
    forwardedProps: omitUndefined({
      ...toForwardedPropsApi(payload.forwarded_props),
      projectId: payload.project_id ?? undefined,
      assistantId: payload.assistant_id ?? undefined,
    }),
    resume,
  })
}

export function toChatRegenerateBody(body: {
  threadId: string
  forwarded_props: ForwardedProps
  content?: string | null
  state?: ChatSendPayload["state"]
}) {
  return createRunAgentInput({
    threadId: body.threadId,
    state: body.state,
    tools: chatTools(body.forwarded_props),
    messages:
      body.content == null
        ? []
        : [{ id: crypto.randomUUID(), role: "user", content: body.content }],
    forwardedProps: toForwardedPropsApi(body.forwarded_props),
  })
}
