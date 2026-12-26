import { useEffect } from "react"
import { create } from "zustand"

import {
  currentAccountSource,
  dataSourceKey,
  useAccountSourceStore,
} from "@/lib/account-source"
import { translateCurrent } from "@/lib/i18n"
import { notifyError } from "@/lib/notify"
import type { McpItem, McpWriteBody } from "@/lib/types"
import type {
  LocalMcpConfig,
  LocalMcpItem,
  LocalMcpRequest,
} from "@/shared/local-mcp"

const empty: LocalMcpItem[] = []
const useDevices = create<{ key: string; items: LocalMcpItem[] }>(() => ({
  key: "",
  items: empty,
}))
type Option<T> = T extends unknown ? Omit<T, "source"> : never

export async function manageLocalMcp(request: Option<LocalMcpRequest>) {
  const source = currentAccountSource()
  const desktop = window.buddyDesktop
  if (!source || !desktop?.localMcp)
    throw new Error(translateCurrent("common.localMcpUnavailable"))
  const key = dataSourceKey()
  const items = await desktop.localMcp({ ...request, source })
  if (dataSourceKey() !== key)
    throw new Error(translateCurrent("common.localMcpUnavailable"))
  useDevices.setState({ key, items })
  return items
}

export function useLocalMcps() {
  const key = useAccountSourceStore(dataSourceKey)
  useEffect(() => {
    if (!window.buddyDesktop?.localMcp || !currentAccountSource()) return
    const refresh = () => {
      void manageLocalMcp({ action: "list" }).catch(() => {
        if (dataSourceKey() === key)
          notifyError(translateCurrent("common.localMcpUnavailable"))
      })
    }
    refresh()
    return window.buddyDesktop.onLocalMcpClosed?.(refresh)
  }, [key])
  return useDevices((state) => (state.key === key ? state.items : empty))
}

export function activeLocalTools() {
  const { key, items } = useDevices.getState()
  if (key !== dataSourceKey() || !currentAccountSource()) return []
  return items.flatMap((server) =>
    server.tools.map(({ name, description, parameters }) => ({
      name,
      description,
      parameters,
    }))
  )
}

export async function editLocalMcp(item: McpItem): Promise<McpItem> {
  const source = currentAccountSource()
  const key = dataSourceKey()
  if (source && window.buddyDesktop?.localMcpConfig) {
    const config = await window.buddyDesktop.localMcpConfig(source, item.id)
    if (key === dataSourceKey()) return { ...item, ...config }
  }
  throw new Error(translateCurrent("common.localMcpUnavailable"))
}

export function localConfig(body: McpWriteBody): LocalMcpConfig {
  if (!body.command || body.type !== 0)
    throw new Error(translateCurrent("common.stdioNeedsACommand"))
  return {
    name: body.name,
    command: body.command,
    args: body.args ?? [],
    env: body.env ?? {},
  }
}

export function useLocalMcpLabel(name?: string) {
  const key = useAccountSourceStore(dataSourceKey)
  return useDevices((state) => {
    if (!name || key !== state.key) return null
    for (const server of state.items) {
      const tool = server.tools.find((entry) => entry.name === name)
      if (tool) return server.name + " · " + tool.original
    }
    return null
  })
}
