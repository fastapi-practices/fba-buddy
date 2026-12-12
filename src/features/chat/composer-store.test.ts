import { beforeEach, describe, expect, it, vi } from "vitest"

const saved = vi.hoisted(() => new Map<string, string>())

vi.mock("@/lib/account-source", () => ({
  sourceStorage: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  },
}))

import { useComposerStore } from "@/features/chat/composer-store"

beforeEach(() => {
  useComposerStore.setState(useComposerStore.getInitialState(), true)
  saved.clear()
})

describe("composer preferences", () => {
  it("persists the selected draft mode and keeps the draft across both modes", async () => {
    const state = useComposerStore.getState()
    state.setDraft("Keep this draft")
    state.setAgentMode("chat")
    expect(useComposerStore.getState()).toMatchObject({
      agent_mode: "chat",
      draft: "Keep this draft",
    })
    const persisted = saved.get("fba-buddy.composer")!
    useComposerStore.setState(useComposerStore.getInitialState(), true)
    saved.set("fba-buddy.composer", persisted)
    await useComposerStore.persist.rehydrate()
    expect(useComposerStore.getState().agent_mode).toBe("chat")
    useComposerStore.getState().setAgentMode("work")
    expect(useComposerStore.getState().agent_mode).toBe("work")
    expect(useComposerStore.getState().draft).toBe("")
  })

  it("starts in work mode with no always-allowed tools", () => {
    expect(useComposerStore.getState()).toMatchObject({
      agent_mode: "work",
      alwaysAllowedTools: [],
    })
  })

  it("restores the selected model settings and always-allowed tools", async () => {
    const state = useComposerStore.getState()
    state.setModel(3, "chat-model")
    state.setThinkingMode("high")
    state.grantAlwaysAllowedTool("write_artifact")
    const persisted = saved.get("fba-buddy.composer")!
    useComposerStore.setState(useComposerStore.getInitialState(), true)
    saved.set("fba-buddy.composer", persisted)

    await useComposerStore.persist.rehydrate()

    expect(useComposerStore.getState()).toMatchObject({
      provider_id: 3,
      model_id: "chat-model",
      thinking: "high",
      alwaysAllowedTools: ["write_artifact"],
    })
  })

  it("keeps an unsent draft out of persisted preferences", async () => {
    useComposerStore.getState().setDraft("Unsent message")
    const persisted = saved.get("fba-buddy.composer")!
    useComposerStore.setState(useComposerStore.getInitialState(), true)
    saved.set("fba-buddy.composer", persisted)

    await useComposerStore.persist.rehydrate()

    expect(useComposerStore.getState().draft).toBe("")
    expect(JSON.parse(persisted).state).not.toHaveProperty("draft")
  })
})
