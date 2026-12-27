import type { HistoryCacheRequest, HistoryCacheSnapshot } from "./history-cache"
import type {
  McpCatalog,
  McpEntry,
  LocalMcpRequest,
  LocalMcpItem,
  LocalMcpConfig,
  LocalMcpCall,
} from "./local-mcp"
import type { AccountSource } from "./account-source"
import type { RuntimeItem, RuntimeRequest } from "./runtimes"
import type { RuntimeSetupEvent } from "./runtime-setup"
import type { DesktopWindowMaterial } from "./window-material"

export const DESKTOP_CHANNELS = {
  webPreview: "buddy:web-preview",
  openExternal: "desktop:open-external",
  historyCache: "desktop:history-cache",
  getSettings: "desktop:get-settings",
  setOpenAtLogin: "desktop:set-open-at-login",
  setProxy: "desktop:set-proxy",
  setWindowMaterial: "desktop:set-window-material",
  isFocused: "desktop:is-focused",
  notify: "desktop:notify",
  loadSession: "session:load",
  saveSession: "session:save",
  clearSession: "session:clear",
  localMcpClosed: "desktop:local-mcp-closed",
  inspectLocalMcp: "desktop:inspect-local-mcp",
  readLocalMcp: "desktop:read-local-mcp",
  localMcp: "desktop:local-mcp",
  localMcpConfig: "desktop:local-mcp-config",
  callLocalMcp: "desktop:call-local-mcp",
  runtimeTools: "desktop:runtime-tools",
  runtimeSetup: "desktop:runtime-setup",
  runLocalSandbox: "desktop:run-local-sandbox",
  sandboxStatus: "desktop:sandbox-status",
  resetSandbox: "desktop:reset-sandbox",
  scanLocalSkills: "desktop:scan-local-skills",
  readLocalSkill: "desktop:read-local-skill",
  ocrExtractText: "desktop:ocr-extract-text",
} as const

export type DesktopProxyMode = "system" | "direct" | "custom"

export type DesktopSettings = {
  openAtLogin: boolean
  proxyMode: DesktopProxyMode
  proxyUrl: string
  updateUrl: string
}

export type DesktopNotifyPayload = {
  title: string
  body: string
}

export type DesktopSessionPayload = {
  accessToken: string | null
  accessTokenExpireTime: string | null
  sessionUuid: string | null
  user: unknown
}

export type DesktopLocalSkillHit = {
  path: string
  name: string
  description: string
  version: string
  source: string
}

type DesktopLocalSkillFile = {
  relativePath: string
  contentBase64: string
}

export type DesktopLocalSkillPayload = {
  name: string
  files: DesktopLocalSkillFile[]
}

export type SandboxScope = { source: AccountSource; conversationId: string }
export type SandboxOptions = {
  network: boolean
  tools: boolean
  heavy: boolean
}
export type SandboxStatus = SandboxOptions & {
  folder?: string
  approved: boolean
}
export type SandboxRequest = SandboxScope &
  SandboxOptions & {
    command: string
    requestId: string
    expiresAt: number
    pickFolder: boolean
    approvedOnly: boolean
  }
export type SandboxResult = {
  output: string
  share: boolean
  failed: boolean
}

export type BuddyDesktopApi = {
  openWebPreview: (url: string) => Promise<void>
  openExternal: (url: string) => Promise<void>
  historyCache: (
    request: HistoryCacheRequest
  ) => Promise<HistoryCacheSnapshot | null>
  platform: string
  getDesktopSettings: () => Promise<DesktopSettings>
  setOpenAtLogin: (openAtLogin: boolean) => Promise<boolean>
  setProxy: (payload: {
    mode: DesktopProxyMode
    url: string
  }) => Promise<boolean>
  setWindowMaterial: (material: DesktopWindowMaterial) => Promise<boolean>
  isWindowFocused: () => Promise<boolean>
  notify: (payload: DesktopNotifyPayload) => Promise<boolean>
  loadSession: () => Promise<DesktopSessionPayload | null>
  saveSession: (payload: DesktopSessionPayload) => Promise<boolean>
  clearSession: () => Promise<boolean>
  onLocalMcpClosed?: (listener: () => void) => () => void
  inspectLocalMcp?: (source: AccountSource, id: number) => Promise<McpCatalog>
  readLocalMcp?: (
    source: AccountSource,
    id: number,
    entry: McpEntry,
    args: Record<string, string>
  ) => Promise<string>
  localMcp?: (request: LocalMcpRequest) => Promise<LocalMcpItem[]>
  localMcpConfig?: (
    source: AccountSource,
    id: number
  ) => Promise<LocalMcpConfig>
  callLocalMcp?: (request: LocalMcpCall) => Promise<string>
  runtimeTools?: (request: RuntimeRequest) => Promise<RuntimeItem[]>
  onRuntimeSetup?: (listener: (event: RuntimeSetupEvent) => void) => () => void
  answerRuntimeSetup?: (
    token: string,
    decision: "install" | "cancel"
  ) => Promise<void>
  runLocalSandbox?: (request: SandboxRequest) => Promise<SandboxResult | null>
  sandboxStatus?: (scope: SandboxScope) => Promise<SandboxStatus | null>
  resetSandbox?: (scope?: SandboxScope) => Promise<void>
  scanLocalSkills: () => Promise<DesktopLocalSkillHit[]>
  readLocalSkill: (skillPath: string) => Promise<DesktopLocalSkillPayload>
  ocrExtractText: (data: Uint8Array, ext: string) => Promise<string>
}
