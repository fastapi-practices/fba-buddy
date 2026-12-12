import { translateCurrent } from "@/lib/i18n"
import { apiRequest, apiStream } from "@/api/http"
import { throwIfStreamFailed } from "@/api/stream"
import { toChatCompletionBody } from "@/api/chat-body"
import type { ChatSendPayload } from "@/lib/types"

export function polishChat(
  body: {
    text: string
    provider_id?: number | null
    model_id?: string | null
  },
  signal?: AbortSignal
) {
  return apiRequest<{ text: string }>("/chat/polish", {
    method: "POST",
    silent: true,
    signal,
    body: JSON.stringify({
      text: body.text,
      providerId: body.provider_id || undefined,
      modelId: body.model_id || undefined,
    }),
  })
}

export async function streamCompletion(
  body: ChatSendPayload,
  signal?: AbortSignal,
  options?: { onRequest?: () => void }
) {
  const response = await apiStream("/chat/completions", {
    method: "POST",
    body: JSON.stringify(toChatCompletionBody(body)),
    signal,
    onRequest: options?.onRequest,
    headers: {
      Accept: "text/event-stream",
    },
  })
  await throwIfStreamFailed(response, translateCurrent("common.generationFailed"))
  return response
}
