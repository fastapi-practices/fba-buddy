import {
  app,
  BrowserWindow,
  nativeTheme,
  session,
  shell,
  ipcMain,
  type BrowserWindowConstructorOptions,
  type IpcMainInvokeEvent,
} from "electron"
import { registerMcpIpc } from "./mcp-ipc"
import { registerRuntimeIpc } from "./runtime-ipc"
import { registerSandboxIpc } from "./sandbox-session"
import { HistoryCache } from "./history-cache"
import { registerHistoryCacheIpc } from "./history-cache-ipc"
import { normalizeAccountSource } from "./account-source"
import type { AccountSource } from "../src/shared/account-source"
import path from "node:path"
import { openWebPreview } from "./web-preview"
import { openSystemBrowser } from "./system-browser"
import {
  VISION_OCR_MAX_BYTES,
  normalizeVisionOcrExt,
  type VisionOcrAddon,
} from "./vision-ocr"
import { fileURLToPath, pathToFileURL } from "node:url"

import {
  DESKTOP_CHANNELS,
  type DesktopNotifyPayload,
  type DesktopSessionPayload,
} from "../src/shared/desktop"
import {
  clearSecureSession,
  loadSecureSession,
  saveSecureSession,
} from "./secure-session"
import { setupAutoUpdate } from "./auto-update"
import { showSystemNotification } from "./system-notify"
import { bindDevToolsShortcuts, installDesktopMenu } from "./devtools"
import { backgroundDesktopSmoke } from "./background-smoke"
import {
  defaultSkillRoots,
  readSkillFiles,
  scanSkillRoots,
} from "./local-skills"
import {
  applyProxy,
  normalizeProxyPayload,
  readDesktopSettings,
  writeDesktopSettings,
} from "./settings"
import {
  createWindowMaterialApplier,
  type WindowMaterialAddon,
} from "./window-material"
import { normalizeDesktopWindowMaterial } from "../src/shared/window-material"
import { desktopPermissionAllowed } from "./permissions"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
let historyCacheIpc: ReturnType<typeof registerHistoryCacheIpc> | undefined

if (backgroundDesktopSmoke && process.platform === "darwin") {
  app.setActivationPolicy("accessory")
}

app.setName("FbaBuddy")
/* Windows 通知走 AppUserModelID，不设任务栏通知不显示；与打包 appId 保持一致 */
app.setAppUserModelId("com.fastapi.fba-buddy")

function appIconPath() {
  return path.join(
    __dirname,
    app.isPackaged ? "../../dist/icon.png" : "../../build/icon.png"
  )
}

function loadWindowMaterialAddon(): WindowMaterialAddon | null {
  const addonPath = app.isPackaged
    ? path.resolve(
        process.resourcesPath,
        "..",
        "Frameworks",
        "fba-window-material.node"
      )
    : path.resolve(
        __dirname,
        "../../.electron-runtime/window-material/fba-window-material.node"
      )
  try {
    const addonModule: { exports: Partial<WindowMaterialAddon> } = {
      exports: {},
    }
    process.dlopen(addonModule, addonPath)
    const { setBackgroundBlurRadius } = addonModule.exports
    if (typeof setBackgroundBlurRadius !== "function") {
      throw new Error("setBackgroundBlurRadius export is missing")
    }
    return { setBackgroundBlurRadius }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(`窗口背景模糊组件不可用，已保留系统 vibrancy: ${message}`)
    return null
  }
}

const applyWindowMaterial = createWindowMaterialApplier(loadWindowMaterialAddon)

function loadVisionOcrAddon(): VisionOcrAddon | null {
  if (process.platform !== "darwin") return null
  const addonPath = app.isPackaged
    ? path.resolve(
        process.resourcesPath,
        "..",
        "Frameworks",
        "fba-vision-ocr.node"
      )
    : path.resolve(
        __dirname,
        "../../.electron-runtime/vision-ocr/fba-vision-ocr.node"
      )
  try {
    const addonModule: { exports: Partial<VisionOcrAddon> } = { exports: {} }
    process.dlopen(addonModule, addonPath)
    const { extractText } = addonModule.exports
    if (typeof extractText !== "function") {
      throw new Error("extractText export is missing")
    }
    return { extractText }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(`系统 OCR 组件不可用: ${message}`)
    return null
  }
}

const visionOcrAddon = loadVisionOcrAddon()

function createWindow() {
  const windowMaterialOptions: BrowserWindowConstructorOptions =
    process.platform === "darwin"
      ? {
          vibrancy: "under-window",
          visualEffectState: "followWindow",
          backgroundColor: "#00000000",
        }
      : {
          backgroundColor: nativeTheme.shouldUseDarkColors
            ? "#181818"
            : "#ffffff",
        }
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 720,
    title: "FbaBuddy",
    icon: appIconPath(),
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 18 },
    ...windowMaterialOptions,
    autoHideMenuBar: true,
    show: false,
    focusable: !backgroundDesktopSmoke,
    skipTaskbar: backgroundDesktopSmoke,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: !backgroundDesktopSmoke,
      disableDialogs: backgroundDesktopSmoke,
    },
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: "deny" }
  })
  win.once("ready-to-show", () => {
    if (!backgroundDesktopSmoke) {
      win.show()
      win.focus()
    }
  })
  bindDevToolsShortcuts(win)

  const devUrl = process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173"
  if (app.isPackaged) {
    win.loadFile(path.join(__dirname, "../../dist/index.html"))
  } else {
    void win.loadURL(devUrl)
  }
}

function assertExecutionFrame(event: IpcMainInvokeEvent) {
  const frame = event.senderFrame
  const trusted = app.isPackaged
    ? frame?.url.split(/[?#]/)[0] ===
      pathToFileURL(path.join(__dirname, "../../dist/index.html")).href
    : Boolean(
        frame &&
        new URL(frame.url).origin ===
          new URL(process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173")
            .origin
      )
  if (frame !== event.sender.mainFrame || !trusted)
    throw new Error("无法从此页面访问桌面执行环境")
}

function registerIpc() {
  ipcMain.handle(DESKTOP_CHANNELS.openExternal, async (event, url: unknown) => {
    assertExecutionFrame(event)
    await openSystemBrowser(url, (address) => shell.openExternal(address))
  })
  ipcMain.handle(
    DESKTOP_CHANNELS.setWindowMaterial,
    (event, rawMaterial: unknown) => {
      assertExecutionFrame(event)
      const material = normalizeDesktopWindowMaterial(rawMaterial)
      const owner = BrowserWindow.fromWebContents(event.sender)
      if (process.platform !== "darwin" || !material || !owner) return false
      return applyWindowMaterial(owner, material)
    }
  )
  ipcMain.handle(DESKTOP_CHANNELS.webPreview, async (event, url: unknown) => {
    assertExecutionFrame(event)
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner) throw new Error("无法找到网页预览所属窗口")
    await openWebPreview(owner, url)
  })
  const userDataPath = app.getPath("userData")
  const historyCache = new HistoryCache(path.join(userDataPath, "cache"))
  const requireAccountSource = (value: AccountSource) => {
    const source = normalizeAccountSource(value)
    const user = loadSecureSession()?.user as { id?: unknown } | undefined
    if (user?.id == null || source.accountId !== String(user.id))
      throw new Error("账号数据源不匹配")
    return source
  }
  registerRuntimeIpc(assertExecutionFrame)
  const resetMcp = registerMcpIpc(assertExecutionFrame, requireAccountSource)
  const resetSandbox = registerSandboxIpc(
    assertExecutionFrame,
    requireAccountSource
  )
  historyCacheIpc = registerHistoryCacheIpc(
    ipcMain,
    historyCache,
    assertExecutionFrame,
    requireAccountSource
  )
  ipcMain.handle(DESKTOP_CHANNELS.getSettings, () => {
    const stored = readDesktopSettings()
    return {
      openAtLogin: app.getLoginItemSettings().openAtLogin,
      proxyMode: stored.proxyMode,
      proxyUrl: stored.proxyUrl,
      updateUrl: stored.updateUrl,
    }
  })

  ipcMain.handle(
    DESKTOP_CHANNELS.setOpenAtLogin,
    (_event, openAtLogin: unknown) => {
      const enabled = openAtLogin === true
      app.setLoginItemSettings({ openAtLogin: enabled })
      writeDesktopSettings({
        ...readDesktopSettings(),
        openAtLogin: enabled,
      })
      return app.getLoginItemSettings().openAtLogin
    }
  )

  ipcMain.handle(
    DESKTOP_CHANNELS.setProxy,
    async (_event, payload: { mode?: unknown; url?: unknown }) => {
      const next = {
        ...readDesktopSettings(),
        ...normalizeProxyPayload(payload ?? {}),
      }
      writeDesktopSettings(next)
      await applyProxy(next)
      return true
    }
  )

  ipcMain.handle(DESKTOP_CHANNELS.isFocused, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return Boolean(win && !win.isDestroyed() && win.isFocused())
  })

  ipcMain.handle(
    DESKTOP_CHANNELS.notify,
    (event, payload: DesktopNotifyPayload) => {
      const win = BrowserWindow.fromWebContents(event.sender)
      const delivered = showSystemNotification({
        title:
          typeof payload?.title === "string" && payload.title.trim()
            ? payload.title
            : "FbaBuddy",
        body: typeof payload?.body === "string" ? payload.body : "回复已完成",
        onClick: () => {
          if (backgroundDesktopSmoke || !win || win.isDestroyed()) {
            return
          }
          if (win.isMinimized()) {
            win.restore()
          }
          win.show()
          win.focus()
        },
      })
      if (
        delivered &&
        !backgroundDesktopSmoke &&
        process.platform === "darwin" &&
        app.dock &&
        win &&
        !win.isDestroyed() &&
        !win.isFocused()
      ) {
        app.dock.bounce("informational")
      }
      return delivered
    }
  )

  ipcMain.handle(DESKTOP_CHANNELS.loadSession, () => loadSecureSession())
  ipcMain.handle(
    DESKTOP_CHANNELS.saveSession,
    (_event, payload: DesktopSessionPayload) => {
      if (
        (loadSecureSession()?.user as { id?: unknown } | undefined)?.id !==
        (payload.user as { id?: unknown } | undefined)?.id
      )
        resetMcp()
      saveSecureSession(payload)
      return true
    }
  )
  ipcMain.handle(DESKTOP_CHANNELS.clearSession, () => {
    resetSandbox()
    resetMcp()
    clearSecureSession()
    return true
  })

  ipcMain.handle(DESKTOP_CHANNELS.scanLocalSkills, () => {
    return scanSkillRoots(defaultSkillRoots())
  })

  ipcMain.handle(
    DESKTOP_CHANNELS.readLocalSkill,
    (_event, skillPath: unknown) => {
      if (typeof skillPath !== "string" || !skillPath.trim()) {
        throw new Error("技能路径无效")
      }
      return readSkillFiles(skillPath)
    }
  )
  ipcMain.handle(DESKTOP_CHANNELS.ocrExtractText, (event, payload: unknown) => {
    assertExecutionFrame(event)
    if (!visionOcrAddon) throw new Error("当前系统不支持本地 OCR")
    const { data, ext } = (payload ?? {}) as {
      data?: unknown
      ext?: unknown
    }
    if (!ArrayBuffer.isView(data)) throw new Error("OCR 文件数据无效")
    if (data.byteLength > VISION_OCR_MAX_BYTES) {
      throw new Error("OCR 文件超出大小限制")
    }
    const normalizedExt = normalizeVisionOcrExt(ext)
    if (!normalizedExt) throw new Error("不支持的 OCR 文件类型")
    const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
    return visionOcrAddon.extractText(buffer, normalizedExt)
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on("second-instance", () => {
    if (backgroundDesktopSmoke) return
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) {
        win.restore()
      }
      win.show()
      win.focus()
    }
  })

  void app.whenReady().then(async () => {
    if (backgroundDesktopSmoke && process.platform === "darwin")
      app.dock?.hide()
    const settings = readDesktopSettings()
    app.setLoginItemSettings({ openAtLogin: settings.openAtLogin })
    await applyProxy(settings)

    session.defaultSession.setPermissionRequestHandler(
      (_webContents, permission, callback) => {
        callback(desktopPermissionAllowed(permission))
      }
    )
    /* 多数 Web API 先做权限检查再发请求，两个 hook 都接上才算完整放行 */
    session.defaultSession.setPermissionCheckHandler(
      (_webContents, permission) => desktopPermissionAllowed(permission)
    )

    registerIpc()
    installDesktopMenu()
    createWindow()
    void setupAutoUpdate()
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  })
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit()
  }
})

app.on("before-quit", () => {
  historyCacheIpc?.close()
})
