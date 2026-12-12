import { openConversation } from "@/app/navigation"
import type { ConversationMessageTarget } from "@/app/conversation-message-location"
import { useSelectionStore } from "./selection-store"
import {
  EMPTY_RIGHT_SIDEBAR,
  useRightSidebarStore,
  type ChatPaneSide,
} from "./right-sidebar-store"

export function selectChatPane(pane: ChatPaneSide) {
  useSelectionStore.getState().setFocusedChatPane(pane)
}

/** 只有正在显示的侧栏对话接收右栏导航 */
export function openConversationInChatTarget(
  id: string,
  target?: ConversationMessageTarget
) {
  const selection = useSelectionStore.getState()
  const sidebar =
    useRightSidebarStore.getState().layouts[selection.chatPaneKey] ??
    EMPTY_RIGHT_SIDEBAR
  if (
    sidebar.open &&
    sidebar.activePanel === "chat" &&
    selection.focusedChatPane === "right"
  ) {
    selection.setSidebarConversationId(id, target)
    selection.markConversationRead(id)
    return
  }
  openConversation(id, target)
}
