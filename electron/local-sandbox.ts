import { app } from "electron"
import { runtimeManager } from "./runtime-ipc"
import type { RuntimePaths } from "./runtime-manager"
import { spawn } from "node:child_process"
import type { SandboxOptions } from "../src/shared/desktop"
import path from "node:path"

const MAX_OUTPUT = 16000

function linuxArgs(
  work: string,
  options: SandboxOptions,
  runtime: RuntimePaths
) {
  const extra: string[] = []
  for (const dir of runtime.roots) extra.push("--ro-bind", dir, dir)
  if (runtime.pythonPath)
    extra.push("--setenv", "PYTHONPATH", runtime.pythonPath)
  if (runtime.nodePath) extra.push("--setenv", "NODE_PATH", runtime.nodePath)
  if (options.tools) {
    for (const dir of [
      "/usr/local/bin",
      "/usr/local/lib",
      "/usr/libexec",
      "/etc/ssl/openssl.cnf",
    ])
      extra.push("--ro-bind-try", dir, dir)
  }
  if (options.network) {
    for (const file of [
      "/etc/resolv.conf",
      "/etc/hosts",
      "/etc/nsswitch.conf",
      "/etc/ssl/certs",
    ])
      extra.push("--ro-bind-try", file, file)
  }
  return [
    "--unshare-all",
    ...(options.network ? ["--share-net"] : []),
    "--unshare-user",
    "--disable-userns",
    "--die-with-parent",
    "--new-session",
    "--clearenv",
    "--setenv",
    "PATH",
    [
      ...runtime.bins,
      options.tools ? "/usr/local/bin:/usr/bin:/bin" : "/usr/bin:/bin",
    ].join(":"),
    "--setenv",
    "HOME",
    "/work",
    "--setenv",
    "GIT_CONFIG_NOSYSTEM",
    "1",
    "--setenv",
    "LANG",
    "C.UTF-8",
    "--ro-bind",
    "/usr/bin",
    "/usr/bin",
    "--ro-bind",
    "/usr/lib",
    "/usr/lib",
    "--ro-bind-try",
    "/usr/lib64",
    "/usr/lib64",
    "--ro-bind",
    "/usr/share",
    "/usr/share",
    "--ro-bind",
    "/bin",
    "/bin",
    "--ro-bind",
    "/lib",
    "/lib",
    "--ro-bind-try",
    "/lib64",
    "/lib64",
    "--dev",
    "/dev",
    "--size",
    "67108864",
    "--tmpfs",
    "/tmp",
    ...extra,
    "--bind",
    work,
    "/work",
    "--remount-ro",
    "/",
    "--chdir",
    "/work",
    "--cap-drop",
    "ALL",
    "--",
    "/bin/sh",
    "-s",
  ]
}

function seatbelt(options: SandboxOptions, runtime: RuntimePaths) {
  let profile = `(version 1)
(deny default)
(allow process-fork process-exec sysctl-read)
(allow file-read* file-map-executable
  (subpath "/System/Library") (literal "/private/var/select/sh")
  (subpath "/usr/bin") (subpath "/usr/lib")
  (subpath "/usr/share") (subpath "/bin") (subpath "/dev/fd")
  (literal "/dev/urandom") (literal "/dev/random"))
(allow file-read* (literal "/") (literal "/usr") (literal "/dev"))
(allow file-read* file-write* (literal "/dev/null") (subpath (param "WORK")))
`
  for (const index of runtime.roots.keys()) {
    profile +=
      '(allow file-read* file-map-executable (subpath (param "TOOL' +
      index +
      '")))\n'
  }
  if (options.tools) {
    profile +=
      '(allow file-read-metadata (literal "/Library") (literal "/Library/Developer") (literal "/opt") (literal "/usr/local") (literal "/Applications"))\n' +
      '(allow file-read* file-map-executable (subpath "/opt/homebrew/bin") (subpath "/opt/homebrew/lib") (subpath "/opt/homebrew/opt") (subpath "/opt/homebrew/Cellar") (subpath "/opt/homebrew/share") (literal "/opt/homebrew/etc/openssl@3/openssl.cnf") (literal "/opt/homebrew/etc/openssl@4/openssl.cnf") (subpath "/usr/local/bin") (subpath "/usr/local/lib") (subpath "/Library/Developer/CommandLineTools") (subpath "/Library/Frameworks/Python.framework") (subpath "/Applications/Xcode.app/Contents/Developer"))\n'
  }
  return (
    profile +
    (options.network
      ? '(allow network-outbound (remote ip "*:*")) (allow mach-lookup (global-name "com.apple.dnssd.service")) (allow file-read* (subpath "/private/etc/ssl") (literal "/private/etc/hosts") (literal "/private/etc/resolv.conf"))'
      : "(deny network*)")
  )
}

export function validLocalCommand(command: unknown): command is string {
  return (
    typeof command === "string" &&
    command.length <= 4096 &&
    command.trim().length > 0 &&
    !/[\p{Cf}\p{Cs}]|[^\S\n\t ]/u.test(command) &&
    !Array.from(command).some(
      (c) => c !== "\n" && c !== "\t" && /\p{Cc}/u.test(c)
    )
  )
}

export async function runLocalSandbox(
  command: string,
  work: string,
  options: SandboxOptions,
  signal?: AbortSignal
) {
  if (!validLocalCommand(command)) throw new Error("无效的本地命令")
  const mac = process.platform === "darwin"
  const windows = process.platform === "win32"
  if (!mac && !windows && process.platform !== "linux")
    throw new Error("当前系统不支持本地沙箱")
  const seconds = options.heavy ? 180 : 60
  signal?.throwIfAborted()
  let file = "/usr/bin/bwrap"
  const runtime: RuntimePaths = runtimeManager()?.paths() ?? {
    roots: [],
    bins: [],
  }
  let args = linuxArgs(work, options, runtime)
  let env: NodeJS.ProcessEnv = {
    PATH: [
      ...runtime.bins,
      options.tools
        ? "/opt/homebrew/bin:/usr/local/bin:/Library/Developer/CommandLineTools/usr/bin:/usr/bin:/bin"
        : "/usr/bin:/bin",
    ].join(":"),
    PYTHONPATH: runtime.pythonPath,
    NODE_PATH: runtime.nodePath,
    GIT_CONFIG_NOSYSTEM: "1",
    HOME: work,
    TMPDIR: work,
    LANG: "C",
  }
  if (mac) {
    file = "/usr/bin/sandbox-exec"
    args = [
      "-D",
      "WORK=" + work,
      ...runtime.roots.flatMap((dir, i) => ["-D", "TOOL" + i + "=" + dir]),
      "-p",
      seatbelt(options, runtime),
      "/bin/sh",
      "-s",
    ]
  } else if (windows) {
    const root = process.env.SystemRoot
    if (!root) throw new Error("Windows 系统路径不可用")
    file = app.isPackaged
      ? path.join(process.resourcesPath, "buddy-sandbox.exe")
      : path.join(app.getAppPath(), ".electron-runtime", "buddy-sandbox.exe")
    args = []
    env = {
      SystemRoot: root,
      WINDIR: root,
      ProgramFiles: process.env.ProgramFiles,
      ProgramData: process.env.ProgramData,
      PATH: path.join(root, "System32"),
      USERPROFILE: process.env.USERPROFILE,
      LOCALAPPDATA: process.env.LOCALAPPDATA,
      APPDATA: process.env.APPDATA,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
    }
  }
  return await new Promise<string>((resolve, reject) => {
    const child = spawn(file, args, {
      cwd: windows ? env.SystemRoot : mac ? work : "/",
      env,
      detached: !windows,
      windowsHide: true,
      stdio: "pipe",
    })
    let output = Buffer.alloc(0)
    let reason = ""
    const stop = () => {
      if (!child.pid) return
      try {
        if (windows) child.stdin.end()
        else process.kill(-child.pid, "SIGKILL")
      } catch {
        // 已退出的进程组无需清理
      }
    }
    signal?.addEventListener("abort", stop, { once: true })
    const timer = setTimeout(
      () => {
        reason ||= "timeout"
        stop()
        child.stdout.destroy()
        child.stderr.destroy()
      },
      (seconds + (windows ? 20 : 0)) * 1000
    )
    const collect = (chunk: Buffer) => {
      if (reason) return
      const available = MAX_OUTPUT - output.length
      output = Buffer.concat([output, chunk.subarray(0, available)])
      if (chunk.length > available) {
        reason = "output truncated"
        stop()
      }
    }
    child.stdout.on("data", collect)
    child.stderr.on("data", collect)
    child.stdin.on("error", () => {
      // 隔离环境初始化失败时标准输入可能提前关闭
    })
    const signalCleanup = () => signal?.removeEventListener("abort", stop)
    child.on("error", (error) => {
      clearTimeout(timer)
      signalCleanup()
      reject(error)
    })
    child.on("exit", stop)
    child.on("close", (code, signal) => {
      clearTimeout(timer)
      signalCleanup()
      const summary = reason || signal || "exit " + code
      const text = output.toString("utf8").replaceAll("\0", "\uFFFD")
      resolve((summary + "\n" + text.replaceAll(work, "/work")).slice(0, 18000))
    })
    if (windows) {
      // 保持输入管道，撤销授权或桌面进程退出时让启动器终止作业并回收目录权限
      child.stdin.write(
        JSON.stringify({
          command,
          work,
          network: options.network,
          tools: options.tools,
          runtime,
          heavy: options.heavy,
        }) + "\n"
      )
      const force = setTimeout(() => child.kill(), (seconds + 25) * 1000)
      child.once("close", () => clearTimeout(force))
    } else {
      child.stdin.end(
        "ulimit -t " +
          seconds +
          " && ulimit -f " +
          (options.heavy ? 524288 : 131072) +
          " && ulimit -n 256 || exit 125\n" +
          command +
          "\n"
      )
    }
  })
}
