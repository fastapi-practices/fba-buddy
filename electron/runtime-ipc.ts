import {
  app,
  ipcMain,
  shell,
  type BrowserWindow,
  type IpcMainInvokeEvent,
} from "electron"
import { randomUUID } from "node:crypto"
import path from "node:path"
import { DESKTOP_CHANNELS } from "../src/shared/desktop"
import { isBundledRuntime, type RuntimeRequest } from "../src/shared/runtimes"
import {
  commandNeeds,
  missingDependency,
  planRuntimeSetup,
  requestedRuntime,
  type RuntimeSetup,
  type RuntimeSetupEvent,
  type SetupProblem,
  type SetupStep,
} from "../src/shared/runtime-setup"
import { RuntimeManager } from "./runtime-manager"

let manager: RuntimeManager | undefined
const pending = new Map<
  string,
  {
    sender: number
    answer: (decision: "install" | "cancel") => void
  }
>()

export function runtimeManager() {
  return manager
}

export function registerRuntimeIpc(
  assertFrame: (event: IpcMainInvokeEvent) => void
) {
  const tools = app.isPackaged
    ? path.join(process.resourcesPath, "tools")
    : path.join(app.getAppPath(), ".electron-runtime", "tools", process.arch)
  const office = app.isPackaged
    ? path.join(process.resourcesPath, "office")
    : path.join(app.getAppPath(), "build", "runtime")
  const service = new RuntimeManager(
    path.join(app.getPath("userData"), "runtimes"),
    tools,
    office
  )
  manager = service
  ipcMain.handle(
    DESKTOP_CHANNELS.runtimeSetup,
    (event, token: string, decision: unknown) => {
      assertFrame(event)
      const request = pending.get(token)
      if (request?.sender !== event.sender.id) return
      if (decision === "install" || decision === "cancel")
        request.answer(decision)
    }
  )
  ipcMain.handle(
    DESKTOP_CHANNELS.runtimeTools,
    async (event, req: RuntimeRequest) => {
      assertFrame(event)
      if (req.action !== "list") {
        if (!service.ids.includes(req.id)) throw new Error("Unknown runtime")
        if (req.action === "reveal") {
          const file = service.reveal(req.id)
          if (file) shell.showItemInFolder(file)
        } else if (req.action === "install" || req.action === "remove") {
          try {
            await service.change(req.id, req.action)
          } catch (error) {
            throw new Error("Runtime operation failed", { cause: error })
          }
        } else throw new Error("Unknown operation")
      }
      return service.ids.map((id) => service.item(id))
    }
  )
}

type CommandContext = { signal: AbortSignal } & (
  | { kind: "sandbox"; command: string; allowSystem: boolean; expires: number }
  | { kind: "mcp"; command: string; args: string[]; server: string }
  | { kind: "recovery"; output: string; expires: number }
)

function setupProblem(cause: unknown, step?: SetupStep): SetupProblem {
  if (!(cause instanceof Error)) return "failed"
  const { code, message, stderr } = cause as NodeJS.ErrnoException & {
    stderr?: string
  }
  const reason = [code, message, stderr].join(" ")
  if (
    /checksum mismatch|integrity checksum|did not match the expected hash/i.test(
      reason
    )
  )
    return "checksum"
  if (/ENOSPC|no space left/i.test(reason)) return "space"
  if (/EPERM|EACCES|permission denied/i.test(reason)) return "permissions"
  if (
    step === "download" ||
    /ENOENT|ENOTFOUND|ETIMEDOUT|failed to fetch/i.test(reason)
  )
    return "source"
  return "failed"
}

// 一个请求只允许原窗口确认，客户端不能通过确认消息指定软件包或下载地址
export async function prepareCommand(
  owner: BrowserWindow,
  context: CommandContext
): Promise<boolean> {
  const service = manager
  if (!service) return true
  const { signal } = context
  const contents = owner.webContents
  const expires =
    context.kind === "mcp" ? Date.now() + 15 * 60_000 : context.expires
  if (signal.aborted || contents.isDestroyed() || expires <= Date.now())
    return false
  const needs = []
  if (context.kind === "recovery") {
    const missing = missingDependency(context.output)?.need
    if (missing) needs.push(missing)
  } else if (context.kind === "mcp") {
    if (!/^[\w.-]+$/.test(context.command)) return true
    const id = requestedRuntime([context.command, ...context.args].join(" "))
    if (id) needs.push({ id, command: context.command })
  } else {
    needs.push(...commandNeeds(context.command))
  }
  const items = planRuntimeSetup(
    needs.filter((need) => service.ids.includes(need.id)),
    (id) => service.item(id),
    (need) =>
      (context.kind === "mcp" ||
        (context.kind === "sandbox" && context.allowSystem)) &&
      service.hasSystemCommand(need.id, need.command)
  )
  if (!items.length) return true
  const token = randomUUID()
  const setup: RuntimeSetup = {
    token,
    context: context.kind,
    items,
    index: 0,
    server: context.kind === "mcp" ? context.server : undefined,
  }

  return new Promise<boolean>((resolve) => {
    const send = (event: RuntimeSetupEvent) => {
      if (!contents.isDestroyed())
        contents.send(DESKTOP_CHANNELS.runtimeSetup, event)
    }
    function finish(done: "ready" | "cancelled" | "expired") {
      if (!pending.delete(token)) return
      clearTimeout(timer)
      signal.removeEventListener("abort", cancel)
      contents.removeListener("destroyed", cancel)
      contents.removeListener("render-process-gone", cancel)
      contents.removeListener("did-start-loading", cancel)
      resolve(done === "ready")
      send({ token, done })
    }
    const cancel = () => finish("cancelled")
    const timer = setTimeout(() => finish("expired"), expires - Date.now())
    const progress = (step: SetupStep) => {
      if (!pending.has(token)) return
      setup.step = step
      send(setup)
    }

    const install = async () => {
      if (
        setup.step ||
        items.some(
          (item) => isBundledRuntime(item.id) || item.source === "unsupported"
        )
      )
        return
      setup.problem = undefined
      try {
        while (setup.index < items.length && pending.has(token)) {
          const { id, version } = items[setup.index]
          progress("preparing")
          if (service.item(id).installed !== version)
            await service.change(id, "install", progress)
          setup.index++
        }
        finish(Date.now() < expires ? "ready" : "expired")
      } catch (cause) {
        if (!pending.has(token)) return
        setup.problem = setupProblem(cause, setup.step)
        setup.step = undefined
        send(setup)
      }
    }

    pending.set(token, {
      sender: contents.id,
      answer: (decision) => {
        if (decision === "cancel") cancel()
        else if (Date.now() >= expires) finish("expired")
        else void install()
      },
    })
    signal.addEventListener("abort", cancel, { once: true })
    contents.once("destroyed", cancel)
    contents.once("render-process-gone", cancel)
    contents.once("did-start-loading", cancel)
    send(setup)
  })
}
