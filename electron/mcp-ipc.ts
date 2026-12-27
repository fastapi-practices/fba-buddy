import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  safeStorage,
  type IpcMainInvokeEvent,
} from "electron"
import { randomInt } from "node:crypto"
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import { z } from "zod"

import { DESKTOP_CHANNELS } from "../src/shared/desktop"
import type {
  McpEntry,
  LocalMcpRequest,
  LocalMcpCall,
  LocalMcpItem,
} from "../src/shared/local-mcp"
import type { AccountSource } from "../src/shared/account-source"
import { accountSourceHash } from "./account-source"
import { prepareCommand } from "./runtime-ipc"
import { localMcpConfig, LocalMcpSession } from "./local-mcp"

const configs = z
  .array(localMcpConfig.extend({ id: z.number().int().negative() }))
  .max(128)

export function registerMcpIpc(
  assertFrame: (event: IpcMainInvokeEvent) => void,
  requireSource: (source: AccountSource) => AccountSource
) {
  const sessions = new Map<number, LocalMcpSession>()
  let owner = ""
  let generation = 0
  let preparation = new AbortController()
  let unwatch: (() => void) | undefined
  function reset() {
    unwatch?.()
    unwatch = undefined
    generation++
    preparation.abort()
    preparation = new AbortController()
    owner = ""
    for (const session of sessions.values()) void session.close()
    sessions.clear()
  }
  function scope(event: IpcMainInvokeEvent, source: AccountSource) {
    assertFrame(event)
    const hash = accountSourceHash(requireSource(source))
    const key = event.sender.id + "-" + hash
    if (key !== owner) {
      reset()
      owner = key
      const release = () => {
        if (owner === key) reset()
      }
      event.sender.once("destroyed", release)
      event.sender.once("render-process-gone", release)
      event.sender.once("did-start-loading", release)
      unwatch = () => {
        event.sender.removeListener("destroyed", release)
        event.sender.removeListener("render-process-gone", release)
        event.sender.removeListener("did-start-loading", release)
      }
    }
    return path.join(app.getPath("userData"), "mcp-" + hash + ".bin")
  }
  function read(file: string) {
    if (!existsSync(file)) return []
    return configs.parse(
      JSON.parse(safeStorage.decryptString(readFileSync(file)))
    )
  }
  function save(file: string, rows: z.infer<typeof configs>) {
    if (
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === "linux" &&
        safeStorage.getSelectedStorageBackend() === "basic_text")
    )
      throw new Error("系统安全存储不可用")
    const bytes = safeStorage.encryptString(JSON.stringify(configs.parse(rows)))
    writeFileSync(file + ".tmp", bytes, { mode: 0o600 })
    renameSync(file + ".tmp", file)
  }
  function connected(
    event: IpcMainInvokeEvent,
    source: AccountSource,
    id: number
  ) {
    scope(event, source)
    const session = sessions.get(id)
    if (!session?.connected) throw new Error("本机 MCP 未连接")
    return session
  }
  ipcMain.handle(
    DESKTOP_CHANNELS.inspectLocalMcp,
    (event, source: AccountSource, id: number) =>
      connected(event, source, id).inspect()
  )
  ipcMain.handle(
    DESKTOP_CHANNELS.readLocalMcp,
    (
      event,
      source: AccountSource,
      id: number,
      entry: McpEntry,
      args: Record<string, string>
    ) => connected(event, source, id).read(entry, args)
  )
  ipcMain.handle(
    DESKTOP_CHANNELS.localMcpConfig,
    (event, source: AccountSource, id: number) => {
      const row = read(scope(event, source)).find((item) => item.id === id)
      if (!row) throw new Error("本机 MCP 不存在")
      return row
    }
  )
  ipcMain.handle(
    DESKTOP_CHANNELS.callLocalMcp,
    async (event, request: LocalMcpCall) => {
      scope(event, request.source)
      const generationAtCall = generation
      const session = [...sessions.values()].find((entry) =>
        entry.tools.some((tool) => tool.name === request.tool)
      )
      if (!session) throw new Error("本机 MCP 未连接")
      const output = await session.call(request)
      if (
        generationAtCall !== generation ||
        ![...sessions.values()].includes(session)
      )
        throw new Error("本机 MCP 已断开")
      return output
    }
  )
  ipcMain.handle(
    DESKTOP_CHANNELS.localMcp,
    async (event, request: LocalMcpRequest) => {
      const file = scope(event, request.source)
      const rows = read(file)
      function list(): LocalMcpItem[] {
        return read(file).map(({ id, name, command }) => ({
          id,
          name,
          command,
          type: 0,
          description: null,
          connected: sessions.get(id)?.connected ?? false,
          tools: sessions.get(id)?.tools ?? [],
        }))
      }
      if (request.action === "list") return list()
      const id = request.id
      const row = rows.find((item) => item.id === id)
      if (id !== undefined && !row) throw new Error("本机 MCP 不存在")
      if (request.action === "save") {
        const incoming = z
          .array(localMcpConfig)
          .min(1)
          .max(row ? 1 : 128)
          .parse(request.configs)
        const next = rows.filter((item) => item !== row)
        for (const config of incoming) {
          if (next.some((item) => item.name === config.name))
            throw new Error("本机 MCP 名称重复")
          const key = row?.id ?? -randomInt(1, 2 ** 47)
          if (next.some((item) => item.id === key)) throw new Error("请重试")
          next.push({ ...config, id: key })
        }
        save(file, next)
      } else if (!row) throw new Error("本机 MCP 不存在")
      else if (request.action === "start") {
        if (sessions.has(row.id)) return list()
        const window = BrowserWindow.fromWebContents(event.sender)
        if (!window) throw new Error("桌面窗口不可用")
        const current = generation
        const zh = app.getLocale().startsWith("zh")
        const { response } = await dialog.showMessageBox(window, {
          type: "warning",
          message: zh
            ? "允许在本机启动此 MCP 服务？"
            : "Start this MCP server on this device?",
          detail: [
            row.name,
            JSON.stringify([row.command, ...row.args]),
            Object.keys(row.env).join(", "),
            zh
              ? "程序将以你的系统权限运行。请仅启动可信命令。"
              : "This process runs with your system permissions. Only start trusted commands.",
          ].join("\n\n"),
          buttons: zh ? ["取消", "启动"] : ["Cancel", "Start"],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        })
        if (generation !== current) throw new Error("本机 MCP 会话已切换")
        if (!response || sessions.has(row.id)) return list()
        if (!Object.keys(row.env).some((key) => key.toLowerCase() === "path")) {
          const ready = await prepareCommand(window, {
            kind: "mcp",
            command: row.command,
            args: row.args,
            server: row.name,
            signal: preparation.signal,
          })
          if (current !== generation) throw new Error("本机 MCP 会话已切换")
          if (!ready || sessions.has(row.id)) return list()
        }
        const saved = read(file).find((item) => item.id === id)
        if (JSON.stringify(saved) !== JSON.stringify(row))
          throw new Error("配置已变更，请重新连接")
        const session = new LocalMcpSession()
        sessions.set(row.id, session)
        const remove = () => {
          if (sessions.get(row.id) === session) {
            sessions.delete(row.id)
            if (!event.sender.isDestroyed())
              event.sender.send(DESKTOP_CHANNELS.localMcpClosed)
          }
        }
        try {
          await session.connect(row, remove)
          if (generation !== current || sessions.get(row.id) !== session) {
            await session.close()
            throw new Error("本机 MCP 会话已结束")
          }
          if (
            [...sessions.values()].reduce(
              (count, s) => count + s.tools.length,
              0
            ) > 128
          ) {
            await session.close()
            throw new Error("最多同时启用 128 个本机工具")
          }
          return list()
        } catch (error) {
          remove()
          throw error
        }
      } else if (request.action === "delete")
        save(
          file,
          rows.filter((item) => item !== row)
        )
      if (row) {
        const active = sessions.get(row.id)
        sessions.delete(row.id)
        if (active) await active.close()
      }
      return list()
    }
  )
  app.on("before-quit", reset)
  return reset
}
