import { apiRequest } from "@/api/http"

export type McpOauthStatus = {
  configured: boolean
  connected: boolean
  expires_time: string | null
}

export function getMcpOauth(id: number, signal?: AbortSignal) {
  return apiRequest<McpOauthStatus>(`/mcps/${id}/oauth`, {
    signal,
    silent: true,
  })
}

export function authorizeMcpOauth(id: number, signal?: AbortSignal) {
  return apiRequest<{ authorization_url: string; expires_seconds: number }>(
    `/mcps/${id}/oauth/authorize`,
    { method: "POST", signal, silent: true }
  )
}

export function disconnectMcpOauth(id: number, signal?: AbortSignal) {
  return apiRequest<null>(`/mcps/${id}/oauth`, {
    method: "DELETE",
    signal,
    silent: true,
  })
}
