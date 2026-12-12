import { afterAll, beforeEach, expect, it, vi } from "vitest"

const saved = vi.hoisted(() => {
  const values = new Map<string, string>()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  })
  return values
})

import { sourceStorageKey, useAccountSourceStore } from "@/lib/account-source"
import { useRightSidebarStore } from "./right-sidebar-store"

beforeEach(() => {
  saved.clear()
  useAccountSourceStore.setState({ account: "sidebar-account" })
  useRightSidebarStore.setState(useRightSidebarStore.getInitialState(), true)
})
afterAll(() => vi.unstubAllGlobals())

it("reopening an existing panel selects it without duplicating its tab", () => {
  const store = useRightSidebarStore.getState()
  store.addPanel("chat-a", "chat")
  store.addPanel("chat-a", "chat")
  expect(useRightSidebarStore.getState().layouts["chat-a"]).toMatchObject({
    panels: ["chat"],
    activePanel: "chat",
  })
})

it("collapsing preserves tabs and selection but exits maximized mode", () => {
  const store = useRightSidebarStore.getState()
  store.addPanel("chat-a", "chat")
  store.setMaximized("chat-a", true)
  store.setOpen("chat-a", false)
  store.setOpen("chat-a", true)
  expect(useRightSidebarStore.getState().layouts["chat-a"]).toMatchObject({
    open: true,
    maximized: false,
    panels: ["chat"],
    activePanel: "chat",
  })
})

it("closing the side chat leaves an empty sidebar", () => {
  const store = useRightSidebarStore.getState()
  store.addPanel("chat-a", "chat")
  store.closePanel("chat-a", "chat")
  expect(useRightSidebarStore.getState().layouts["chat-a"]).toMatchObject({
    open: true,
    panels: [],
    activePanel: null,
  })
})

it("restores each conversation's panels from account storage without restoring maximization", async () => {
  const store = useRightSidebarStore.getState()
  store.addPanel("chat-a", "chat")
  store.addPanel("chat-b", "chat")
  store.setMaximized("chat-b", true)
  const key = sourceStorageKey("fba-buddy.right-sidebar")
  const persisted = saved.get(key)!
  useRightSidebarStore.setState(useRightSidebarStore.getInitialState(), true)
  saved.set(key, persisted)
  await useRightSidebarStore.persist.rehydrate()
  expect(useRightSidebarStore.getState().layouts["chat-a"].activePanel).toBe(
    "chat"
  )
  expect(useRightSidebarStore.getState().layouts["chat-b"]).toMatchObject({
    activePanel: "chat",
    maximized: false,
  })
  useAccountSourceStore.setState({ account: "another-account" })
  useRightSidebarStore.setState(useRightSidebarStore.getInitialState(), true)
  await useRightSidebarStore.persist.rehydrate()
  expect(useRightSidebarStore.getState().layouts).toEqual({})
})
