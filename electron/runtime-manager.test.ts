import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { it, expect, vi } from "vitest"
import { RuntimeManager } from "./runtime-manager"
import { downloads } from "./runtime-assets"

it("keeps the working copy on checksum failure and rejects uninstalling dependencies", async () => {
  const asset = downloads(process.platform + "-" + process.arch)
  if (!asset) return
  const root = await mkdtemp(path.join(tmpdir(), "buddy-runtime-"))
  const directory = path.join(root, "offline")
  vi.stubEnv("FBA_BUDDY_RUNTIME_SOURCE", directory)
  try {
    const service = new RuntimeManager(
      path.join(root, "tools"),
      path.join(root, "bundled"),
      directory
    )
    await mkdir(directory)
    await mkdir(service.folder("docx"), { recursive: true })
    const existing = path.join(service.folder("docx"), "previous")
    await writeFile(existing, "intact")
    await writeFile(
      path.join(directory, path.basename(asset.docx.url)),
      "wrong download"
    )
    const progress = vi.fn()
    const installation = service.change("docx", "install", progress)
    expect(service.change("docx", "install")).toBe(installation)
    await expect(installation).rejects.toThrow("Checksum mismatch")
    expect(progress).toHaveBeenLastCalledWith("verify")
    expect(await readFile(existing, "utf8")).toBe("intact")
    await mkdir(service.folder("nodeOffice"))
    await expect(service.change("node", "remove")).rejects.toThrow(
      "Runtime in use"
    )
    await expect(service.change("uv", "remove")).rejects.toThrow(
      "Unsupported runtime"
    )
  } finally {
    vi.unstubAllEnvs()
    await rm(root, { force: true, recursive: true })
  }
})
