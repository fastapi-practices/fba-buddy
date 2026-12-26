import { existsSync } from "node:fs"
import { mkdtemp, realpath, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { expect, it, vi } from "vitest"
import { runLocalSandbox } from "./local-sandbox"

vi.mock("electron", () => ({
  app: { isPackaged: false, getAppPath: () => process.cwd() },
}))

const win = process.platform === "win32"
const options = { tools: false, network: false, heavy: false }

// 使用独立临时目录验证原生启动器，不读取用户文件或访问外部网络
it.runIf(
  process.platform === "darwin" ||
    (win &&
      (process.env.CI || existsSync(".electron-runtime/buddy-sandbox.exe")))
)(
  "runs multiline scripts and only reuses files in the same workspace",
  async () => {
    const root = await realpath(tmpdir())
    const first = await mkdtemp(path.join(root, "buddy-first-"))
    const other = await mkdtemp(path.join(root, "buddy-other-"))
    try {
      const write = win
        ? "Set-Content -Path marker.txt -Value 'saved'\nGet-Content marker.txt"
        : "echo saved > marker.txt\ncat marker.txt"
      const read = win ? "Get-Content marker.txt" : "cat marker.txt"
      expect(await runLocalSandbox(write, first, options)).toMatch(
        /^exit 0\n.*saved/s
      )
      expect(await runLocalSandbox(read, first, options)).toContain("saved")
      const check = win
        ? "if (Test-Path marker.txt) { exit 1 }\nWrite-Output fresh"
        : "test ! -f marker.txt && echo fresh"
      expect(await runLocalSandbox(check, other, options)).toMatch(
        /^exit 0\n.*fresh/s
      )
    } finally {
      await rm(first, { recursive: true, force: true })
      await rm(other, { recursive: true, force: true })
    }
  },
  90000
)
