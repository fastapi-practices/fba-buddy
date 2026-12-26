import { currentAccountSource } from "@/lib/account-source"
import type { McpEntry, McpCatalog } from "@/shared/local-mcp"
export type { McpEntry, McpCatalog } from "@/shared/local-mcp"
import { apiRequest } from "@/api/http"
import type { McpAppReference } from "@/features/chat/mcp-app"

export async function inspectMcp(id: number, signal: AbortSignal) {
  if (id < 0) {
    const source = currentAccountSource()
    if (!source || !window.buddyDesktop?.inspectLocalMcp)
      throw new Error("Local MCP unavailable")
    return window.buddyDesktop.inspectLocalMcp(source, id)
  }
  return apiRequest<McpCatalog>(`/mcps/${id}/inspect`, {
    method: "POST",
    signal,
    silent: true,
  })
}

export async function readMcpEntry(
  id: number,
  entry: McpEntry,
  args: Record<string, string>,
  signal: AbortSignal
) {
  if (id < 0) {
    const source = currentAccountSource()
    if (!source || !window.buddyDesktop?.readLocalMcp)
      throw new Error("Local MCP unavailable")
    return window.buddyDesktop.readLocalMcp(source, id, entry, args)
  }
  return apiRequest<string>(`/mcps/${id}/read`, {
    method: "POST",
    signal,
    silent: true,
    body: JSON.stringify({
      kind: entry.uri ? "resource" : "prompt",
      key: entry.uri ?? entry.name,
      arguments: args,
    }),
  })
}

export function mcpAppRequest<T>(
  conversationId: string,
  ref: McpAppReference,
  action: "resource" | "tool-info" | "approve-tool" | "call-tool",
  signal: AbortSignal,
  tool?: {
    name: string
    arguments: Record<string, unknown>
    approval_token?: string
  }
) {
  return apiRequest<T>(
    `/conversations/${encodeURIComponent(conversationId)}/mcp-apps/${action}`,
    {
      method: "POST",
      signal,
      silent: true,
      body: JSON.stringify({
        mcp_id: ref.mcpId,
        tool_name: ref.toolName,
        resource_uri: ref.resourceUri,
        ...tool,
      }),
    }
  )
}
