import { existsSync } from "node:fs"
import {
  access,
  copyFile,
  mkdir,
  mkdtemp,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import path from "node:path"
import { downloads, unpack } from "../electron/runtime-assets.ts"

const root = path.resolve(".electron-runtime")
const arches = process.argv.slice(2)
for (const arch of arches.length ? arches : [process.arch]) {
  const platform = process.platform + "-" + arch
  const assets = downloads(platform)
  if (!assets) throw new Error("Unsupported desktop target: " + platform)
  const target = path.join(root, "tools", arch)
  await mkdir(target, { recursive: true })
  for (const id of ["uv", "bgrep", "rg"]) {
    const dir = path.join(target, id)
    if (!assets[id]) {
      await rm(dir, { recursive: true, force: true })
      continue
    }
    const stamp = assets[id].sha256
    const binary = id + (process.platform === "win32" ? ".exe" : "")
    if (existsSync(path.join(dir, stamp)) && existsSync(path.join(dir, binary)))
      continue
    const tmp = await mkdtemp(path.join(root, "prepare-"))
    try {
      await unpack(id, platform, tmp, path.join(root, "downloads"))
      await access(path.join(tmp, binary))
      if (id === "uv") await access(path.join(tmp, binary.replace("uv", "uvx")))
      await writeFile(path.join(tmp, stamp), "")
      await rm(dir, { recursive: true, force: true })
      await rename(tmp, dir)
    } finally {
      await rm(tmp, { recursive: true, force: true })
    }
  }
  await copyFile(
    "build/runtime/uv-LICENSE-MIT",
    path.join(target, "uv", "LICENSE-MIT")
  )
}
