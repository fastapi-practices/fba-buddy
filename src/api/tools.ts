import { splitMcpImport } from "@/features/mcp/mcp"
import { isPermissionProfileId } from "@/features/settings/access-policy"
import { apiRequest } from "@/api/http"
import type {
  McpItem,
  McpWriteBody,
  PermissionProfile,
  QuickPhraseItem,
  QuickPhraseWriteBody,
  WebSearchAvailability,
} from "@/lib/types"

export async function listPermissionProfiles(signal?: AbortSignal) {
  const profiles = await apiRequest<PermissionProfile[]>(
    "/permission-profiles/all",
    { signal, silent: true }
  )
  return profiles.filter(
    (profile) => profile.status === 1 && isPermissionProfileId(profile.id)
  )
}

export function listMcps() {
  return apiRequest<McpItem[]>("/mcps/all").then((items) =>
    items.filter((item) => item.type === 1 || item.type === 2)
  )
}

function remoteMcpBody(body: McpWriteBody) {
  if (
    (body.type !== 1 && body.type !== 2) ||
    body.command != null ||
    body.env != null ||
    body.args != null
  ) {
    throw new Error("STDIO requires the desktop app")
  }
  return JSON.stringify(body)
}

export function createMyMcp(body: McpWriteBody) {
  return apiRequest<null>("/mcps/me", {
    method: "POST",
    body: remoteMcpBody(body),
  })
}

export function updateMyMcp(pk: number, body: McpWriteBody) {
  return apiRequest<null>(`/mcps/me/${pk}`, {
    method: "PUT",
    body: remoteMcpBody(body),
  })
}

export function deleteMyMcp(pk: number) {
  return apiRequest<null>(`/mcps/me/${pk}`, { method: "DELETE" })
}

export function cloneMyMcp(pk: number) {
  return apiRequest<null>(`/mcps/me/${pk}/clone`, { method: "POST" })
}

export function importMyMcps(json: string) {
  const { local, remote } = splitMcpImport(json)
  if (local.length || !remote) throw new Error("STDIO requires the desktop app")
  return apiRequest<{ created: number; skipped: string[] }>("/mcps/me/import", {
    method: "POST",
    body: JSON.stringify({ config: remote }),
  })
}

export function listQuickPhrases() {
  return apiRequest<QuickPhraseItem[]>("/quick-phrases/all")
}

export function createMyQuickPhrase(body: QuickPhraseWriteBody) {
  return apiRequest<null>("/quick-phrases/me", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function updateMyQuickPhrase(pk: number, body: QuickPhraseWriteBody) {
  return apiRequest<null>(`/quick-phrases/me/${pk}`, {
    method: "PUT",
    body: JSON.stringify(body),
  })
}

export function deleteMyQuickPhrase(pk: number) {
  return apiRequest<null>(`/quick-phrases/me/${pk}`, { method: "DELETE" })
}

export function getWebSearchAvailability() {
  return apiRequest<WebSearchAvailability>("/web-search-options")
}
