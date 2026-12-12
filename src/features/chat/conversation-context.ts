import { createContext, useContext } from "react"

/** 当前消息所属会话 ID，供消息内的交互组件发起会话级请求 */
export const ConversationIdContext = createContext<string | null>(null)

export function useConversationId() {
  return useContext(ConversationIdContext)
}
