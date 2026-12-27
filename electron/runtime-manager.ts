import { execFile } from "node:child_process"
import {
  accessSync,
  constants,
  existsSync,
  lstatSync,
  readFileSync,
  statSync,
} from "node:fs"
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import { release } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"
import {
  runtimeGroups,
  runtimeIdsFor,
  isBundledRuntime,
  runtimeParents,
  type RuntimeId,
  type RuntimeItem,
} from "../src/shared/runtimes"
import type { SetupStep } from "../src/shared/runtime-setup"
import catalog from "../build/runtime/catalog.json"
import { downloads, unpack } from "./runtime-assets"

const exec = promisify(execFile)
const windows = process.platform === "win32"
const platform = process.platform + "-" + process.arch
const exe = windows ? ".exe" : ""
const bin = windows ? "" : "bin/"
const commands = {
  python: bin + (windows ? "python.exe" : "python3"),
  node: bin + "node" + exe,
  git: windows ? "cmd/git.exe" : "bin/git",
  docx: "docx" + exe,
  bgrep: "bgrep" + exe,
  rg: "rg" + exe,
  uv: "uv" + exe,
}

function usable(file: string) {
  try {
    accessSync(file, constants.X_OK)
    return statSync(file).isFile()
  } catch {
    return false
  }
}

function systemTool(id: RuntimeId, command?: string) {
  if (id === "pythonOffice" || id === "nodeOffice") return
  const name = command
    ? command + (windows && ["npx", "npm"].includes(command) ? ".cmd" : exe)
    : path.basename(commands[id])
  const dirs = [
    ...(process.env.PATH || "").split(path.delimiter),
    ...(windows ? [] : ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"]),
  ]
  for (const dir of dirs) {
    if (!path.isAbsolute(dir)) continue
    const file = path.join(dir, name)
    if (usable(file)) return file
  }
}

export type RuntimePaths = {
  roots: string[]
  bins: string[]
  pythonPath?: string
  nodePath?: string
}
const npmEntry = windows ? "node_modules/npm/bin/" : "lib/node_modules/npm/bin/"

export class RuntimeManager {
  readonly ids = runtimeIdsFor(platform, Number.parseInt(release(), 10))
  readonly home: string
  readonly cache: string
  readonly tools: string
  readonly office: string
  private readonly jobs = new Map<RuntimeId, Promise<void>>()
  private queue = Promise.resolve()

  constructor(home: string, tools: string, office: string) {
    this.home = home
    this.cache = path.join(home, "cache")
    this.tools = tools
    this.office = office
  }

  folder(id: RuntimeId) {
    return path.join(isBundledRuntime(id) ? this.tools : this.home, id)
  }

  private healthy(id: RuntimeId, dir: string) {
    try {
      const st = lstatSync(dir)
      if (!st.isDirectory() || st.isSymbolicLink()) return false
      if (id === "pythonOffice")
        return [
          "pandas",
          "openpyxl",
          "PIL",
          "office_oxide",
          "reportlab",
          "pdfplumber",
          "pypdf",
          "pypdfium2",
        ].every((name) => existsSync(path.join(dir, name)))
      if (id === "nodeOffice")
        return existsSync(path.join(dir, "node_modules/pptxgenjs/package.json"))
      if (
        id === "node" &&
        !["npm-cli.js", "npx-cli.js"].every((name) =>
          existsSync(path.join(dir, npmEntry, name))
        )
      )
        return false
      if (id === "uv" && !usable(path.join(dir, "uvx" + exe))) return false
      return usable(path.join(dir, commands[id]))
    } catch {
      return false
    }
  }

  hasSystemCommand(id: RuntimeId, command: string) {
    const name = command
      .trim()
      .split(/\s+/, 1)[0]
      .replace(/\.(exe|cmd)$/i, "")
    return !!systemTool(id, name)
  }

  item(id: RuntimeId): RuntimeItem {
    const version = catalog.versions[id]
    const record = { id, version }
    if (!downloads(platform)) return { ...record, source: "unsupported" }
    const dir = this.folder(id)
    if (isBundledRuntime(id))
      return { ...record, source: this.healthy(id, dir) ? "bundled" : "broken" }
    const requiredBy = runtimeGroups.office.find(
      (child) => runtimeParents[child] === id && existsSync(this.folder(child))
    )
    if (!existsSync(dir))
      return {
        ...record,
        requiredBy,
        source: systemTool(id) ? "system" : "missing",
      }
    if (
      (id === "pythonOffice" || id === "nodeOffice") &&
      this.item(runtimeParents[id]).source !== "managed"
    )
      return { ...record, source: "broken" }
    if (this.healthy(id, dir)) {
      try {
        const installed = readFileSync(
          path.join(dir, ".version"),
          "utf8"
        ).trim()
        if (installed)
          return { ...record, requiredBy, source: "managed", installed }
      } catch {
        /* 安装记录缺失时允许修复 */
      }
    }
    return { ...record, requiredBy, source: "broken" }
  }

  paths(): RuntimePaths {
    const result: RuntimePaths = { roots: [], bins: [] }
    for (const id of this.ids) {
      const dir = this.folder(id)
      if (!existsSync(dir)) continue
      const { source } = this.item(id)
      if (source !== "bundled" && source !== "managed") continue
      if (dir.includes(path.delimiter)) continue
      result.roots.push(dir)
      if (id === "pythonOffice") result.pythonPath = dir
      else if (id === "nodeOffice")
        result.nodePath = path.join(dir, "node_modules")
      else result.bins.push(path.dirname(path.join(dir, commands[id])))
    }
    return result
  }

  // 只解析裸命令，保留用户指定的绝对路径和自定义启动器
  resolve(command: string, args: string[], paths: RuntimePaths) {
    const name = command.replace(/\.(exe|cmd)$/i, "")
    const node = this.folder("node")
    if ((name === "npx" || name === "npm") && paths.roots.includes(node)) {
      return {
        command: path.join(node, commands.node),
        args: [path.join(node, npmEntry, name + "-cli.js"), ...args],
      }
    }
    if (!/^(python3?|node|git|docx|uvx?|bgrep|rg)$/.test(name))
      return { command, args }
    for (const dir of paths.bins) {
      const file = path.join(dir, name + exe)
      if (usable(file)) return { command: file, args }
    }
    return { command, args }
  }

  reveal(id: RuntimeId) {
    const item = this.item(id)
    if (item.source === "system") return systemTool(id)
    if (item.source === "managed" || item.source === "bundled")
      return this.folder(id)
  }

  change(
    id: RuntimeId,
    action: "install" | "remove",
    progress?: (step: SetupStep) => void
  ) {
    if (isBundledRuntime(id) || !downloads(platform))
      return Promise.reject(new Error("Unsupported runtime"))
    const job = this.jobs.get(id)
    if (job)
      return action === "install"
        ? job
        : Promise.reject(new Error("Installation in progress"))
    const next = this.queue.then(async () => {
      if (action === "remove") {
        if (this.item(id).requiredBy) throw new Error("Runtime in use")
        await rm(this.folder(id), { force: true, recursive: true })
        return
      }
      if (id === "pythonOffice" || id === "nodeOffice") {
        const parent = runtimeParents[id]
        const { installed, version } = this.item(parent)
        if (installed !== version) await this.install(parent, progress)
      }
      await this.install(id, progress)
    })
    this.queue = next.catch(() => {})
    if (action === "install") {
      this.jobs.set(id, next)
      void this.queue.then(() => this.jobs.delete(id))
    }
    return next
  }

  private async install(id: RuntimeId, progress?: (step: SetupStep) => void) {
    await mkdir(this.home, { recursive: true })
    const stage = await mkdtemp(path.join(this.home, ".install-"))
    const dir = path.join(stage, "new")
    const target = this.folder(id)
    const backup = target + ".previous"
    try {
      if (existsSync(backup) && !existsSync(target))
        await rename(backup, target)
      if (id === "pythonOffice" || id === "nodeOffice") {
        progress?.("install")
        await this.installOffice(id, dir)
        progress?.("verify")
      } else {
        await unpack(id, platform, dir, this.cache, progress)
        if (
          windows &&
          id === "python" &&
          !existsSync(path.join(dir, "python3.exe"))
        ) {
          await copyFile(
            path.join(dir, "python.exe"),
            path.join(dir, "python3.exe")
          )
        }
        progress?.("verify")
        await exec(path.join(dir, commands[id]), ["--version"], {
          cwd: dir,
          env: this.installEnv(dir),
          timeout: 30000,
          windowsHide: true,
        })
      }
      if (!this.healthy(id, dir)) throw new Error("Incomplete runtime")
      await writeFile(path.join(dir, ".version"), catalog.versions[id])
      await rm(backup, { recursive: true, force: true })
      const replacing = existsSync(target)
      if (replacing) await rename(target, backup)
      try {
        await rename(dir, target)
      } catch (error) {
        if (replacing) await rename(backup, target)
        throw error
      }
      if (replacing)
        await rm(backup, { recursive: true, force: true }).catch(() => {})
    } finally {
      await rm(stage, { recursive: true, force: true })
    }
  }

  private installEnv(dir: string): NodeJS.ProcessEnv {
    const { SystemRoot, TEMP, TMP, TMPDIR, HTTPS_PROXY, HTTP_PROXY, NO_PROXY } =
      process.env
    return {
      SystemRoot,
      TEMP,
      TMP,
      TMPDIR,
      HTTPS_PROXY,
      HTTP_PROXY,
      NO_PROXY,
      HOME: dir,
      USERPROFILE: dir,
      LANG: "en_US.UTF-8",
      PYTHONNOUSERSITE: "1",
      PATH: [
        path.dirname(path.join(this.folder("node"), commands.node)),
        windows ? path.join(SystemRoot!, "System32") : "/usr/bin:/bin",
      ].join(path.delimiter),
    }
  }

  private async installOffice(id: "pythonOffice" | "nodeOffice", dir: string) {
    await mkdir(dir, { recursive: true })
    const source = process.env.FBA_BUDDY_RUNTIME_SOURCE
    const offline = source && path.isAbsolute(source) ? source : undefined
    const opts = {
      cwd: dir,
      env: this.installEnv(dir),
      windowsHide: true,
      timeout: 480000,
    }
    if (id === "pythonOffice") {
      const python = path.join(this.folder("python"), commands.python)
      const mirror = process.env.FBA_BUDDY_PYPI
      const index = offline
        ? ["--no-index", "--offline", "--find-links", offline]
        : mirror
          ? ["--default-index", mirror]
          : []
      await exec(
        path.join(this.folder("uv"), commands.uv),
        [
          "pip",
          "install",
          "--no-config",
          "--python",
          python,
          "--no-python-downloads",
          "--cache-dir",
          path.join(this.cache, "uv"),
          "--target",
          dir,
          "--require-hashes",
          "--only-binary",
          ":all:",
          "--link-mode",
          "copy",
          ...index,
          "-r",
          path.join(this.office, "requirements.txt"),
        ],
        opts
      )
      await exec(
        python,
        [
          "-B",
          "-c",
          "import pandas, openpyxl, PIL, office_oxide, reportlab, pdfplumber, pypdf, pypdfium2",
        ],
        { ...opts, env: { ...opts.env, PYTHONPATH: dir } }
      )
      return
    }
    const node = path.join(this.folder("node"), commands.node)
    const npm = path.join(this.folder("node"), npmEntry, "npm-cli.js")
    await copyFile(
      path.join(this.office, "package.json"),
      path.join(dir, "package.json")
    )
    const lock = JSON.parse(
      await readFile(path.join(this.office, "package-lock.json"), "utf8")
    )
    if (offline) {
      for (const entry of Object.values<{ resolved?: string }>(lock.packages)) {
        if (entry.resolved)
          entry.resolved = pathToFileURL(
            path.join(offline, path.basename(entry.resolved))
          ).href
      }
    }
    await writeFile(path.join(dir, "package-lock.json"), JSON.stringify(lock))
    await exec(
      node,
      [
        npm,
        "ci",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--no-update-notifier",
        "--cache",
        path.join(this.cache, "npm"),
        ...(offline
          ? ["--offline"]
          : [
              "--registry",
              process.env.FBA_BUDDY_NPM || "https://registry.npmjs.org",
            ]),
      ],
      opts
    )
    await exec(node, ["-e", "require('pptxgenjs')"], opts)
  }
}
