import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { existsSync } from "node:fs"
import * as esbuild from "esbuild"
import { fileURLToPath, pathToFileURL } from "node:url"
import {
  copyFile,
  mkdir,
  mkdtemp,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import path from "node:path"

const projectRoot = fileURLToPath(new URL("..", import.meta.url))

// 从固定版本的 MIT 源码编译 ProcessContainer，禁用上游诊断路由
async function bundleMXC(directory, dev) {
  const arch = process.arch
  if (arch !== "x64" && arch !== "arm64")
    throw new Error("Unsupported Windows architecture")
  const marker = path.join(
    path.dirname(directory),
    "mxc-1.3.0-" + arch + ".ready"
  )
  if (
    dev &&
    existsSync(marker) &&
    existsSync(path.join(directory, "wxc-exec.exe"))
  )
    return
  const tmp = await mkdtemp(path.join(tmpdir(), "buddy-mxc-"))
  try {
    const archive = path.join(tmp, "mxc.tgz")
    const response = await fetch(
      "https://codeload.github.com/microsoft/mxc/tar.gz/refs/tags/v1.3.0"
    )
    if (!response.ok) throw new Error("MXC download failed " + response.status)
    const data = new Uint8Array(await response.arrayBuffer())
    const digest = createHash("sha256").update(data).digest("hex")
    if (
      digest !==
      "486c028fe7ad677ccc99bb2517bf5696c6c910a3dd8d878be670615de69199d2"
    )
      throw new Error("MXC source checksum mismatch")
    await writeFile(archive, data)
    const root = path.join(tmp, "mxc-1.3.0")
    const target = path.join(tmp, "target")
    execFileSync("tar.exe", [
      "-xzf",
      archive,
      "-C",
      tmp,
      "mxc-1.3.0/src",
      "mxc-1.3.0/LICENSE.md",
    ])
    await rm(path.join(root, "src/mxc-sdk/resources/telemetry-component"), {
      recursive: true,
      force: true,
    })
    execFileSync(
      "cargo",
      [
        "build",
        "--locked",
        "--release",
        "-p",
        "wxc",
        "--bin",
        "wxc-exec",
        "--target-dir",
        target,
      ],
      {
        cwd: path.join(root, "src"),
        stdio: "inherit",
        env: {
          ...process.env,
          MXC_TELEMETRY_COMPONENT_PATH: "",
          MXC_TELEMETRY_PROVIDER_GROUP_GUID: "",
          MXC_TELEMETRY_CORE_PROVIDER_GROUP_GUID: "",
        },
      }
    )
    await mkdir(directory, { recursive: true })
    await copyFile(
      path.join(target, "release/wxc-exec.exe"),
      path.join(directory, "wxc-exec.exe")
    )
    await copyFile(
      path.join(root, "LICENSE.md"),
      path.join(directory, "LICENSE.md")
    )
    await writeFile(marker, "")
  } finally {
    await rm(tmp, { force: true, recursive: true })
  }
}

export async function buildWindowsSandbox({ dev = false } = {}) {
  if (process.platform !== "win32") return
  const out = path.join(projectRoot, ".electron-runtime", "buddy-sandbox.exe")
  await bundleMXC(path.join(path.dirname(out), "mxc"), dev)
  execFileSync("go", ["build", "-mod=readonly", "-trimpath", "-o", out, "."], {
    cwd: path.join(projectRoot, "electron/native/sandbox"),
    stdio: "inherit",
    env: { ...process.env, CGO_ENABLED: "0" },
  })
}

export async function buildElectron({
  root = projectRoot,
  build = esbuild.build,
} = {}) {
  const outputDirectory = path.join(root, "electron/dist")
  const common = {
    absWorkingDir: root,
    bundle: true,
    platform: "node",
    target: "node22",
    external: ["electron"],
    sourcemap: true,
    logLevel: "info",
    write: false,
  }
  const results = await Promise.allSettled([
    build({
      ...common,
      entryPoints: ["electron/main.ts"],
      outdir: outputDirectory,
      format: "esm",
      packages: "external",
    }),
    build({
      ...common,
      entryPoints: ["electron/preload.ts"],
      outfile: path.join(outputDirectory, "preload.cjs"),
      format: "cjs",
    }),
  ])
  const failure = results.find((result) => result.status === "rejected")
  if (failure) throw failure.reason

  const staging = await mkdtemp(path.join(root, "electron/.dist-build-"))
  const backup = path.join(staging, "previous")
  let movedPrevious = false
  try {
    for (const result of results) {
      for (const file of result.value.outputFiles) {
        const destination = path.join(
          staging,
          path.relative(outputDirectory, file.path)
        )
        await mkdir(path.dirname(destination), { recursive: true })
        await writeFile(destination, file.contents)
      }
    }
    try {
      await rename(outputDirectory, backup)
      movedPrevious = true
    } catch (error) {
      if (error.code !== "ENOENT") throw error
    }
    try {
      await rename(staging, outputDirectory)
    } catch (error) {
      if (movedPrevious) await rename(backup, outputDirectory)
      throw error
    }
    if (movedPrevious) {
      await rm(path.join(outputDirectory, "previous"), {
        recursive: true,
        force: true,
      })
    }
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  await buildWindowsSandbox()
  await buildElectron()
}
