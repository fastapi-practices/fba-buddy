import { contextBridge, ipcRenderer } from "electron"

import {
  DESKTOP_CHANNELS,
  type BuddyDesktopApi,
  type DesktopNotifyPayload,
  type DesktopProxyMode,
  type DesktopSessionPayload,
} from "../src/shared/desktop"
import type { DesktopWindowMaterial } from "../src/shared/window-material"

const buddyDesktop: BuddyDesktopApi = {
  openWebPreview: (url) => ipcRenderer.invoke(DESKTOP_CHANNELS.webPreview, url),
  openExternal: (url) => ipcRenderer.invoke(DESKTOP_CHANNELS.openExternal, url),
  historyCache: (request) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.historyCache, request),
  platform: process.platform,
  getDesktopSettings: () => ipcRenderer.invoke(DESKTOP_CHANNELS.getSettings),
  setOpenAtLogin: (openAtLogin: boolean) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.setOpenAtLogin, openAtLogin),
  setProxy: (payload: { mode: DesktopProxyMode; url: string }) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.setProxy, payload),
  setWindowMaterial: (material: DesktopWindowMaterial) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.setWindowMaterial, material),
  isWindowFocused: () => ipcRenderer.invoke(DESKTOP_CHANNELS.isFocused),
  notify: (payload: DesktopNotifyPayload) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.notify, payload),
  loadSession: () => ipcRenderer.invoke(DESKTOP_CHANNELS.loadSession),
  saveSession: (payload: DesktopSessionPayload) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.saveSession, payload),
  clearSession: () => ipcRenderer.invoke(DESKTOP_CHANNELS.clearSession),
  onLocalMcpClosed: (listener) => {
    const closed = () => listener()
    ipcRenderer.on(DESKTOP_CHANNELS.localMcpClosed, closed)
    return () => {
      ipcRenderer.removeListener(DESKTOP_CHANNELS.localMcpClosed, closed)
    }
  },
  inspectLocalMcp: (source, id) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.inspectLocalMcp, source, id),
  readLocalMcp: (source, id, entry, args) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.readLocalMcp, source, id, entry, args),
  localMcp: (request) => ipcRenderer.invoke(DESKTOP_CHANNELS.localMcp, request),
  localMcpConfig: (source, id) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.localMcpConfig, source, id),
  callLocalMcp: (request) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.callLocalMcp, request),
  onRuntimeSetup: (listener) => {
    const receive = (
      _event: Electron.IpcRendererEvent,
      setup: Parameters<typeof listener>[0]
    ) => listener(setup)
    ipcRenderer.on(DESKTOP_CHANNELS.runtimeSetup, receive)
    return () => {
      ipcRenderer.removeListener(DESKTOP_CHANNELS.runtimeSetup, receive)
    }
  },
  answerRuntimeSetup: (token, decision) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.runtimeSetup, token, decision),
  runtimeTools: (request) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.runtimeTools, request),
  runLocalSandbox: (request) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.runLocalSandbox, request),
  sandboxStatus: (scope) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.sandboxStatus, scope),
  resetSandbox: (scope) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.resetSandbox, scope),
  scanLocalSkills: () => ipcRenderer.invoke(DESKTOP_CHANNELS.scanLocalSkills),
  readLocalSkill: (skillPath: string) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.readLocalSkill, skillPath),
  ocrExtractText: (data: Uint8Array, ext: string) =>
    ipcRenderer.invoke(DESKTOP_CHANNELS.ocrExtractText, { data, ext }),
}

contextBridge.exposeInMainWorld("buddyDesktop", buddyDesktop)
