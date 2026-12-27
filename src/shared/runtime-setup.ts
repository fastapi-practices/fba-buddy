import { runtimeParents, type RuntimeId, type RuntimeItem } from "./runtimes"

export type SetupStep =
  "preparing" | "download" | "unpack" | "install" | "verify"
export type SetupProblem =
  "checksum" | "space" | "permissions" | "source" | "failed"
export type RuntimeSetup = {
  token: string
  context: "sandbox" | "mcp" | "recovery"
  server?: string
  items: RuntimeItem[]
  index: number
  step?: SetupStep
  problem?: SetupProblem
}

export type RuntimeSetupEvent =
  RuntimeSetup | { token: string; done: "ready" | "cancelled" | "expired" }

export type RuntimeNeed = { id: RuntimeId; command: string }

const pythonOffice =
  /^(?:pandas|openpyxl|pypdf|pypdfium2|pdfplumber|reportlab|PIL|office_oxide|pptx_to_md|xlsx_reader)$/

function importsOffice(script: string) {
  for (const match of script.matchAll(
    /(?:\bfrom|\bimport|\s-m)\s+([\w.]+(?:\s*,\s*[\w.]+)*)/g
  )) {
    if (
      match[1]
        .split(",")
        .some((name) => pythonOffice.test(name.trim().split(".")[0]))
    )
      return true
  }
  return false
}

// 仅识别受管的裸命令，不解释变量、执行脚本或读取用户文件
export function requestedRuntime(command: string): RuntimeId | undefined {
  const name = command
    .trim()
    .split(/\s+/, 1)[0]
    .replace(/\.(exe|cmd)$/i, "")
    .toLowerCase()
  switch (name) {
    case "python":
    case "python3":
      return importsOffice(command) ? "pythonOffice" : "python"
    case "node":
      return /(?:\brequire\s*\(\s*|\bimport\s*\(?\s*|\bfrom\s*)['"]pptxgenjs['"]/.test(
        command
      )
        ? "nodeOffice"
        : "node"
    case "npx":
    case "npm":
      return "node"
    case "uvx":
    case "uv":
      return "uv"
    case "rg":
    case "bgrep":
    case "git":
    case "docx":
      return name
  }
}

// 跳过引号内的分隔符、注释和 here-document 内的脚本
export function commandNeeds(command: string): RuntimeNeed[] {
  const needs: RuntimeNeed[] = []
  const add = (line: string) => {
    const statement = line
      .trim()
      .replace(/^(?:env\s+|[A-Za-z_]\w*=\S+\s+)*/, "")
    const id = requestedRuntime(statement)
    if (id) needs.push({ id, command: statement.split(/\s+/, 1)[0] })
  }
  let start = 0
  let quote = ""
  for (let i = 0; i < command.length; i++) {
    const c = command[i]
    if (c === "\\" && quote !== "'") {
      i++
    } else if (quote) {
      if (c === quote) quote = ""
    } else if (c === '"' || c === "'") {
      quote = c
    } else if (c === "#" && (i === start || /\s/.test(command[i - 1]))) {
      add(command.slice(start, i))
      i = command.indexOf("\n", i)
      if (i < 0) return needs
      start = i + 1
    } else if (c === "\n" || c === ";" || c === "|" || c === "&") {
      const line = command.slice(start, i)
      const delimiter =
        c === "\n" && line.match(/<<-?\s*['"]?(\w+)['"]?\s*$/)?.[1]
      if (delimiter) {
        const end = command.indexOf("\n" + delimiter, i)
        if (end < 0) break
        i = end + delimiter.length
      }
      add(command.slice(start, i))
      start = i + 1
    }
  }
  add(command.slice(start))
  return needs
}

// 执行后的输出只用于提示，不作为下载地址或要执行的命令
export function missingDependency(
  output: string
): { name: string; need?: RuntimeNeed } | undefined {
  const python =
    /ModuleNotFoundError: No module named ['"]([\w.]{1,100})['"]/.exec(
      output
    )?.[1]
  if (python)
    return {
      name: python,
      need: pythonOffice.test(python.split(".")[0])
        ? { id: "pythonOffice", command: "python" }
        : undefined,
    }
  const npm =
    /Cannot find (?:module|package) ['"]((?:@[\w.-]+\/)?[\w.-]{1,100})['"]/.exec(
      output
    )?.[1]
  if (npm)
    return {
      name: npm,
      need:
        npm === "pptxgenjs" ? { id: "nodeOffice", command: "node" } : undefined,
    }
  const missing =
    /(?:^|:\s+)([\w.-]{1,100}): (?:command )?not found\s*$/im.exec(output) ??
    /(?:The term |无法将)[‘'“"]?([\w.-]{1,100})['’”"]?(?: is not recognized|项识别为)/i.exec(
      output
    )
  if (!missing) return
  const name = missing[1]
  const id = requestedRuntime(name)
  return { name, need: id ? { id, command: name } : undefined }
}

export function planRuntimeSetup(
  needs: RuntimeNeed[],
  item: (id: RuntimeId) => RuntimeItem,
  available: (need: RuntimeNeed) => boolean
) {
  const plan = new Map<RuntimeId, RuntimeItem>()
  for (const need of needs) {
    const { id } = need
    const tool = item(id)
    if (tool.source === "managed" || tool.source === "bundled") continue
    if (tool.source === "system" && available(need)) continue
    if (id === "pythonOffice" || id === "nodeOffice") {
      const parent = item(runtimeParents[id])
      if (parent.installed !== parent.version) plan.set(parent.id, parent)
      if (id === "pythonOffice") {
        const uv = item("uv")
        if (uv.source !== "bundled") plan.set(uv.id, uv)
      }
    }
    plan.set(id, tool)
  }
  return [...plan.values()]
}
