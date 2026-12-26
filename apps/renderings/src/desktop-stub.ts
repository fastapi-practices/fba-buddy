import type { BuddyDesktopApi } from "@/shared/desktop"

/**
 * 桌面能力模拟：预览页跑在浏览器里，没有 Electron 主进程，
 * 这里补一份最小桌面能力，让预览页能真实点开桌面相关入口
 */
export function installLocalPreviewDesktop() {
  let connected = false
  const api: BuddyDesktopApi = {
    localMcp: async (request) => {
      if (request.action === "start" || request.action === "stop")
        connected = request.action === "start"
      return [
        {
          id: -1,
          type: 0,
          command: "uvx",
          name: "本机时间",
          description: null,
          connected,
          tools: connected
            ? [
                {
                  name: "local_mcp_000000000000000000000000_get_time",
                  original: "get_time",
                  description: "查询本机时间",
                  parameters: { type: "object" },
                },
              ]
            : [],
        },
      ]
    },
    openWebPreview: async () => undefined,
    openExternal: async () => undefined,
    historyCache: async () => null,
    platform: "darwin",
    getDesktopSettings: async () => ({
      openAtLogin: false,
      proxyMode: "system",
      proxyUrl: "",
      updateUrl: "",
    }),
    setOpenAtLogin: async () => false,
    setProxy: async () => false,
    setWindowMaterial: async () => false,
    isWindowFocused: async () => true,
    notify: async () => false,
    loadSession: async () => null,
    saveSession: async () => true,
    clearSession: async () => true,
    scanLocalSkills: async () => [],
    readLocalSkill: async () => ({ name: "", files: [] }),
    ocrExtractText: async () => "",
  }
  window.buddyDesktop = api
}
