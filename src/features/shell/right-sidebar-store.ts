import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import { sourceStorage } from "@/lib/account-source"

export type RightSidebarPanel = "chat"
export type ChatPaneSide = "left" | "right"

export type RightSidebarState = {
  open: boolean
  maximized: boolean
  panels: RightSidebarPanel[]
  activePanel: RightSidebarPanel | null
}

export const EMPTY_RIGHT_SIDEBAR: RightSidebarState = {
  open: false,
  maximized: false,
  panels: [],
  activePanel: null,
}

type RightSidebarStore = {
  layouts: Record<string, RightSidebarState>
  setOpen: (hostKey: string, open: boolean) => void
  setMaximized: (hostKey: string, maximized: boolean) => void
  addPanel: (hostKey: string, panel: RightSidebarPanel) => void
  selectPanel: (hostKey: string, panel: RightSidebarPanel) => void
  closePanel: (hostKey: string, panel: RightSidebarPanel) => void
}

export const useRightSidebarStore = create<RightSidebarStore>()(
  persist(
    (set) => {
      const update = (
        hostKey: string,
        change: (state: RightSidebarState) => RightSidebarState
      ) =>
        set((store) => ({
          layouts: {
            ...store.layouts,
            [hostKey]: change(store.layouts[hostKey] ?? EMPTY_RIGHT_SIDEBAR),
          },
        }))
      return {
        layouts: {},
        setOpen: (hostKey, open) =>
          update(hostKey, (state) => ({
            ...state,
            open,
            maximized: open && state.maximized,
          })),
        setMaximized: (hostKey, maximized) =>
          update(hostKey, (state) => ({ ...state, maximized })),
        addPanel: (hostKey, panel) =>
          update(hostKey, (state) => ({
            ...state,
            open: true,
            panels: state.panels.includes(panel)
              ? state.panels
              : [...state.panels, panel],
            activePanel: panel,
          })),
        selectPanel: (hostKey, panel) =>
          update(hostKey, (state) =>
            state.panels.includes(panel)
              ? { ...state, activePanel: panel }
              : state
          ),
        closePanel: (hostKey, panel) =>
          update(hostKey, (state) => {
            const panels = state.panels.filter((item) => item !== panel)
            const index = state.panels.indexOf(panel)
            return {
              ...state,
              panels,
              maximized: panels.length > 0 && state.maximized,
              activePanel:
                state.activePanel === panel
                  ? (panels[Math.max(0, index - 1)] ?? null)
                  : state.activePanel,
            }
          }),
      }
    },
    {
      name: "fba-buddy.right-sidebar",
      storage: createJSONStorage(() => sourceStorage),
      partialize: (state) => ({
        layouts: Object.fromEntries(
          Object.entries(state.layouts).map(([key, layout]) => [
            key,
            { ...layout, maximized: false },
          ])
        ),
      }),
    }
  )
)

export function useRightSidebar(hostKey: string) {
  return useRightSidebarStore(
    (state) => state.layouts[hostKey] ?? EMPTY_RIGHT_SIDEBAR
  )
}
