import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { createReadStream, createWriteStream, existsSync } from "node:fs"
import { chmod, copyFile, mkdir, mkdtemp, rename, rm } from "node:fs/promises"
import path from "node:path"
import { pipeline } from "node:stream/promises"
import { promisify } from "node:util"
import catalog from "../build/runtime/catalog.json" with { type: "json" }

import type { SetupStep } from "../src/shared/runtime-setup"

type Download = { url: string; sha256: string }
type Archive = keyof (typeof catalog.platforms)["darwin-arm64"]
type Downloads = Record<Exclude<Archive, "bgrep" | "rg">, Download> &
  Partial<Record<"bgrep" | "rg", Download>>

const platforms: Partial<Record<string, Downloads>> = catalog.platforms

export function downloads(platform: string) {
  return Object.hasOwn(platforms, platform) ? platforms[platform] : undefined
}

const run = promisify(execFile)

async function verify(file: string, asset: Download) {
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest("hex") === asset.sha256
}

// 只接受应用目录清单中的制品，内网镜像和离线目录使用相同的校验值
async function download(
  asset: Download,
  cache: string,
  progress?: (step: SetupStep) => void
) {
  const file = path.join(cache, asset.sha256)
  if (await verify(file, asset).catch(() => false)) return file
  const source = process.env.FBA_BUDDY_RUNTIME_SOURCE
  const name = decodeURIComponent(path.basename(asset.url))
  await mkdir(cache, { recursive: true })
  const staging = await mkdtemp(path.join(cache, ".download-"))
  const temp = path.join(staging, "archive")
  try {
    if (source && path.isAbsolute(source)) {
      await copyFile(path.join(source, name), temp)
    } else {
      progress?.("download")
      const url = source
        ? new URL(encodeURIComponent(name), source.replace(/\/?$/, "/"))
        : new URL(asset.url)
      if (url.protocol !== "https:") throw new Error("HTTPS required")
      const curl =
        process.platform === "win32"
          ? path.join(process.env.SystemRoot!, "System32", "curl.exe")
          : "/usr/bin/curl"
      if (existsSync(curl)) {
        await run(
          curl,
          [
            "--disable",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "-fsSL",
            "--max-filesize",
            "268435456",
            "--connect-timeout",
            "15",
            "--max-time",
            "240",
            "--retry",
            "1",
            "-o",
            temp,
            url.href,
          ],
          { windowsHide: true, timeout: 500000 }
        )
      } else {
        const res = await fetch(url, { signal: AbortSignal.timeout(300_000) })
        if (!res.ok || !res.body || !res.url.startsWith("https:"))
          throw new Error("Download failed: " + name)
        await pipeline(res.body, createWriteStream(temp, { flags: "wx" }))
      }
    }
    progress?.("verify")
    if (!(await verify(temp, asset)))
      throw new Error("Checksum mismatch: " + name)
    await rename(temp, file)
    return file
  } finally {
    await rm(staging, { force: true, recursive: true })
  }
}

export async function unpack(
  id: Archive,
  platform: string,
  dest: string,
  cache: string,
  progress?: (step: SetupStep) => void
) {
  const assets = downloads(platform)
  if (!assets) throw new Error("Unsupported platform")
  const win = platform.startsWith("win32-")
  const asset = assets[id]
  if (!asset) throw new Error("Tool unavailable for " + platform + ": " + id)
  const archive = await download(asset, cache, progress)
  await mkdir(dest, { recursive: true })
  if (id === "docx") {
    const file = path.join(dest, win ? "docx.exe" : "docx")
    await copyFile(archive, file)
    await chmod(file, 0o755)
    for (const [name, asset] of Object.entries(catalog.notices)) {
      await copyFile(
        await download(asset, cache, progress),
        path.join(dest, name)
      )
    }
    return
  }
  progress?.("unpack")
  const opts = { cwd: dest, timeout: 120000, windowsHide: true }
  const strip =
    id === "node" || id === "python" || id === "rg" || (id === "uv" && !win)
  const tar = win
    ? path.join(process.env.SystemRoot!, "System32", "tar.exe")
    : "/usr/bin/tar"
  await run(
    tar,
    ["-xf", archive, ...(strip ? ["--strip-components=1"] : [])],
    opts
  )
}
