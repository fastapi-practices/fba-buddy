import type { AccountSource } from "./account-source"

export type McpEntry = {
  name: string
  description?: string | null
  uri?: string | null
  arguments: Record<string, boolean>
}

export type McpCatalog = {
  elapsed_ms: number
  tools: {
    name: string
    description: string | null
    read_only: boolean
    policy: "allow" | "ask" | "deny"
  }[]
  prompts: McpEntry[]
  resources: McpEntry[]
}

export type LocalMcpConfig = {
  name: string
  command: string
  args: string[]
  env: Record<string, string>
}

export type LocalMcpTool = {
  name: string
  original: string
  description: string
  parameters: Record<string, unknown>
}

export type LocalMcpItem = {
  id: number
  name: string
  command: string
  type: 0
  description: null
  connected: boolean
  tools: LocalMcpTool[]
}

export type LocalMcpRequest = {
  source: AccountSource
} & (
  | { action: "list" }
  | { action: "save"; configs: LocalMcpConfig[]; id?: number }
  | { action: "delete" | "start" | "stop"; id: number }
)

export type LocalMcpCall = {
  source: AccountSource
  requestId: string
  expiresAt: number
  tool: string
  arguments: string
}
