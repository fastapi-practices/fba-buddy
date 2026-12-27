import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  type IpcMainInvokeEvent,
} from "electron"
import { lstat, mkdtemp, realpath, rm } from "node:fs/promises"
import { homedir, tmpdir } from "node:os"
import path from "node:path"
import type { AccountSource } from "../src/shared/account-source"
import {
  DESKTOP_CHANNELS,
  type SandboxRequest,
  type SandboxScope,
  type SandboxStatus,
} from "../src/shared/desktop"
import { accountSourceHash } from "./account-source"
import { prepareCommand } from "./runtime-ipc"
import { runLocalSandbox, validLocalCommand } from "./local-sandbox"

type Workspace = {
  dir: string
  identity: string
  temporary: boolean
  status: SandboxStatus
  expires?: NodeJS.Timeout
}

async function directoryIdentity(dir: string) {
  const info = await lstat(dir, { bigint: true })
  if (!info.isDirectory() || (await realpath(dir)) !== dir)
    throw new Error("工作目录已更换，请重新授权")
  return [info.dev, info.ino].join("-")
}

function contains(parent: string, dir: string) {
  const rel = path.relative(parent, dir)
  return (
    !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep)
  )
}

async function createWorkspace(folder?: string): Promise<Workspace> {
  const dir = folder
    ? await realpath(folder)
    : await mkdtemp(path.join(await realpath(tmpdir()), "buddy-"))
  if (folder) {
    const protectedDirs = [
      app.getPath("userData"),
      app.getAppPath(),
      process.resourcesPath,
      process.env.SystemRoot,
      process.env.ProgramFiles,
    ]
    if (
      contains(dir, homedir()) ||
      path.dirname(dir) === dir ||
      /[\p{Cc}\p{Cf}]/u.test(dir) ||
      (process.platform === "win32" && !/^[A-Za-z]:\\/.test(dir)) ||
      protectedDirs.some(
        (item) => item && (contains(dir, item) || contains(item, dir))
      )
    ) {
      throw new Error("请选择独立的项目目录")
    }
  }
  return {
    dir,
    identity: await directoryIdentity(dir),
    temporary: !folder,
    status: {
      approved: false,
      network: false,
      heavy: false,
      tools: false,
      folder: folder ? path.basename(dir) : undefined,
    },
  }
}

async function dispose(work: Workspace) {
  clearTimeout(work.expires)
  if (work.temporary && (await directoryIdentity(work.dir)) === work.identity)
    await rm(work.dir, { force: true, recursive: true, maxRetries: 3 })
}

async function confirmCommand(
  owner: BrowserWindow,
  work: Workspace,
  req: SandboxRequest
) {
  const zh = app.getLocale().startsWith("zh")
  const network = req.network
    ? zh
      ? "允许联网"
      : "Network enabled"
    : zh
      ? "离线"
      : "Offline"
  const tools = req.tools
    ? zh
      ? "扩展工具路径"
      : "Extra tool paths"
    : zh
      ? "系统工具路径"
      : "System tool paths"
  const { response } = await dialog.showMessageBox(owner, {
    type: "warning",
    message: zh ? "允许在本地沙箱运行命令吗？" : "Run in the local sandbox?",
    detail: [
      zh ? "可读写、删除目录中的文件" : "Can read, modify and delete files in",
      work.dir,
      [network, tools, req.heavy ? "180 s" : "60 s"].join(" · "),
      zh
        ? "授权本会话后，后续同权限命令将自动执行并向模型发送成功输出。可在会话的「更多」菜单中撤销授权，闲置 30 分钟后自动失效。"
        : "Conversation approval runs subsequent commands with these permissions and shares successful output automatically. Revoke access in the conversation’s More menu. Approval expires after 30 minutes idle.",
      "",
      req.command,
    ].join("\n"),
    buttons: zh
      ? ["取消", "仅本次，预览结果", "本会话执行并发送"]
      : [
          "Cancel",
          "Run once and preview",
          "Run and share for this conversation",
        ],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  })
  return response
}

export function registerSandboxIpc(
  assertFrame: (event: IpcMainInvokeEvent) => void,
  requireSource: (value: AccountSource) => AccountSource
) {
  const sessions = new Map<string, Workspace>()
  const executed = new Map<string, number>()
  let active: { key: string; controller: AbortController } | undefined

  function keyFor(event: IpcMainInvokeEvent, scope: SandboxScope) {
    assertFrame(event)
    const { conversationId, source } = scope
    if (
      typeof conversationId !== "string" ||
      !conversationId ||
      conversationId.length > 256
    )
      throw new Error("无效会话")
    return [
      event.sender.id,
      accountSourceHash(requireSource(source)),
      conversationId,
    ].join("/")
  }

  function remove(key: string) {
    if (active?.key === key) active.controller.abort()
    const work = sessions.get(key)
    sessions.delete(key)
    if (work)
      void dispose(work).catch(() => console.warn("沙箱临时目录清理失败"))
  }

  function reset() {
    active?.controller.abort()
    for (const key of sessions.keys()) remove(key)
  }

  ipcMain.handle(
    DESKTOP_CHANNELS.resetSandbox,
    (event, scope?: SandboxScope) => {
      assertFrame(event)
      if (scope) remove(keyFor(event, scope))
      else reset()
    }
  )
  ipcMain.handle(
    DESKTOP_CHANNELS.sandboxStatus,
    (event, scope: SandboxScope) =>
      sessions.get(keyFor(event, scope))?.status ?? null
  )

  ipcMain.handle(
    DESKTOP_CHANNELS.runLocalSandbox,
    async (event, req: SandboxRequest) => {
      const key = keyFor(event, req)
      const owner = BrowserWindow.fromWebContents(event.sender)
      const {
        command,
        requestId,
        expiresAt,
        network,
        tools,
        heavy,
        pickFolder,
        approvedOnly,
      } = req
      const expires = expiresAt * 1000
      const id = key + "/" + requestId
      for (const [item, time] of executed)
        if (time <= Date.now()) executed.delete(item)
      if (
        !owner ||
        !validLocalCommand(command) ||
        !/^[a-f0-9]{32}$/.test(requestId) ||
        !Number.isSafeInteger(expiresAt) ||
        expires <= Date.now() ||
        executed.has(id) ||
        ![network, tools, heavy, pickFolder, approvedOnly].every(
          (v) => typeof v === "boolean"
        )
      )
        throw new Error("本地沙箱请求无效、已执行或已过期")
      if (active) throw new Error("已有本地沙箱请求正在处理")
      const controller = new AbortController()
      active = { key, controller }
      const current = () =>
        !controller.signal.aborted &&
        !owner.isDestroyed() &&
        expires > Date.now() &&
        keyFor(event, req) === key
      const previous = sessions.get(key)
      clearTimeout(previous?.expires)
      let work = previous
      try {
        const status = previous?.status
        const approved =
          status?.approved &&
          !pickFolder &&
          status.tools === tools &&
          status.heavy === heavy &&
          status.network === network
        if (approvedOnly && !approved) return null
        if (pickFolder) {
          const selection = await dialog.showOpenDialog(owner, {
            properties: ["openDirectory", "createDirectory"],
          })
          if (selection.canceled || !selection.filePaths[0] || !current())
            return null
          work = await createWorkspace(selection.filePaths[0])
        }
        work ??= await createWorkspace()
        if (!current()) return null
        const response = approved ? 2 : await confirmCommand(owner, work, req)
        if (response !== 1 && response !== 2) return null
        if (!current()) return null
        const ready = await prepareCommand(owner, {
          kind: "sandbox",
          command,
          allowSystem: tools,
          expires,
          signal: controller.signal,
        })
        if (!ready || !current()) return null
        if ((await directoryIdentity(work.dir)) !== work.identity)
          throw new Error("工作目录已更换，请重置授权")
        if (!current()) return null
        if (previous && previous !== work)
          void dispose(previous).catch(() =>
            console.warn("沙箱临时目录清理失败")
          )
        sessions.set(key, work)
        work.status = {
          folder: work.status.folder,
          network: response === 2 && network,
          tools: response === 2 && tools,
          heavy: response === 2 && heavy,
          approved: response === 2,
        }
        executed.set(id, expires)
        const output = await runLocalSandbox(
          command,
          work.dir,
          { network, tools, heavy },
          controller.signal
        )
        if (!current()) return null
        const failed = !output.startsWith("exit 0\n")
        if (failed) {
          work.status.approved = false
          await prepareCommand(owner, {
            kind: "recovery",
            output,
            expires,
            signal: controller.signal,
          })
          if (!current()) return null
        }
        return { output, failed, share: !failed && work.status.approved }
      } catch (cause) {
        if (work) work.status.approved = false
        throw cause
      } finally {
        active = undefined
        const saved = sessions.get(key)
        if (work && saved !== work && work !== previous)
          void dispose(work).catch(() => {})
        if (saved) saved.expires = setTimeout(() => remove(key), 30 * 60 * 1000)
      }
    }
  )
  app.on("web-contents-created", (_, contents) => {
    const prefix = contents.id + "/"
    const clear = () => {
      if (active?.key.startsWith(prefix)) active.controller.abort()
      for (const key of sessions.keys()) if (key.startsWith(prefix)) remove(key)
    }
    contents.on("did-start-navigation", (details) => {
      if (details.isMainFrame && !details.isSameDocument) clear()
    })
    contents.once("destroyed", clear)
  })
  app.on("before-quit", reset)
  return reset
}
