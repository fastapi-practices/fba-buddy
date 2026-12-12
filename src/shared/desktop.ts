import type { HistoryCacheRequest, HistoryCacheSnapshot } from "./history-cache"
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
  scanLocalSkills: () => Promise<DesktopLocalSkillHit[]>
  readLocalSkill: (skillPath: string) => Promise<DesktopLocalSkillPayload>
  ocrExtractText: (data: Uint8Array, ext: string) => Promise<string>
}
