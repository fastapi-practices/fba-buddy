import { useContext } from "react"

import type { ComposerLayoutProps } from "@/components/ai-elements/thread"

import { ChatComposer } from "./chat-composer"
import { ChatPaneSlotsContext } from "./chat-pane-slots"
import { ComposerContextDisplay } from "./composer-context-display"
import { ConversationProjectSelector } from "./conversation-project-selector"

// Slot components stay the same function identity so a model catalog refresh
// does not remount the composer picker.
export function ChatComposerLayoutSlot({
  input,
  actions,
}: ComposerLayoutProps) {
  const {
    conversationId,
    projectId,
    onProjectChange,
    projectDisabled,
    providers,
    defaultModel,
  } = useContext(ChatPaneSlotsContext)
  return (
    <ChatComposer
      input={input}
      actions={actions}
      providers={providers}
      defaultModel={defaultModel}
      conversationId={conversationId}
      project={
        <ConversationProjectSelector
          conversationId={conversationId}
          draftProjectId={projectId}
          disabled={projectDisabled}
          onDraftProjectChange={onProjectChange}
        />
      }
      usage={<ComposerContextDisplay providers={providers} />}
    />
  )
}
