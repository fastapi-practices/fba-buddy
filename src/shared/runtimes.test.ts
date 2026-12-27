import { describe, expect, it } from "vitest"
import { runtimeIdsFor, type RuntimeId, type RuntimeItem } from "./runtimes"
import {
  commandNeeds,
  missingDependency,
  planRuntimeSetup,
  requestedRuntime,
} from "./runtime-setup"

describe("runtime selection", () => {
  it("exposes one bundled search command supported by the host", () => {
    function search(platform: string, darwinMajor = 0) {
      return runtimeIdsFor(platform, darwinMajor).filter(
        (id) => id === "bgrep" || id === "rg"
      )
    }
    expect(search("darwin-arm64", 24)).toEqual(["bgrep"])
    expect(search("darwin-arm64", 23)).toEqual(["rg"])
    expect(search("darwin-x64", 24)).toEqual(["rg"])
    expect(search("linux-x64")).toEqual(["bgrep"])
    expect(search("win32-x64")).toEqual(["bgrep"])
  })

  it("resolves MCP launchers and leaves user-specified executables alone", () => {
    expect(requestedRuntime("npx.cmd")).toBe("node")
    expect(requestedRuntime("python3 -V")).toBe("python")
    expect(requestedRuntime("/opt/custom/python")).toBeUndefined()
    expect(requestedRuntime("echo python")).toBeUndefined()
  })
  it("includes local office packages for recognized document scripts", () => {
    expect(requestedRuntime('python3 -c "import pandas"')).toBe("pythonOffice")
    expect(requestedRuntime("node -e \"require('pptxgenjs')\"")).toBe(
      "nodeOffice"
    )
  })

  it("recognizes chained commands and inline scripts without treating quoted text as commands", () => {
    const code = [
      'echo "skip && node" # git status',
      "cd /work && env OUTPUT=2026 python3 - <<'PY'",
      "from openpyxl import Workbook",
      'print("ok; docx")',
      "PY",
      "git status | bgrep annual",
    ].join("\n")
    expect(commandNeeds(code).map(({ id }) => id)).toEqual([
      "pythonOffice",
      "git",
      "bgrep",
    ])
    expect(
      commandNeeds("node.exe --version; npm.cmd --version").map(
        (n) => n.command
      )
    ).toEqual(["node.exe", "npm.cmd"])
    expect(requestedRuntime("python3 pandas.py")).toBe("python")
  })

  it("groups missing packages with their own runtime, skipping available commands and duplicates", () => {
    const lookup = (id: RuntimeId): RuntimeItem => ({
      id,
      version: "1",
      source:
        id === "uv"
          ? "bundled"
          : id === "python" || id === "git"
            ? "system"
            : "missing",
    })
    const needs = commandNeeds(
      'git status && python3 -c "import pandas"; python3 -c "import PIL"'
    )
    const plan = planRuntimeSetup(needs, lookup, () => true)
    expect(plan.map((item) => item.id)).toEqual(["python", "pythonOffice"])
    expect(
      planRuntimeSetup(commandNeeds("git status"), lookup, () => false)
    ).toEqual([lookup("git")])
    expect(
      planRuntimeSetup(
        needs,
        (id) => ({ id, version: "1", installed: "1", source: "managed" }),
        () => false
      )
    ).toEqual([])
  })

  it("offers only known tools for missing commands or dependencies after execution", () => {
    expect(
      missingDependency("exit 127\n/bin/sh: line 1: docx: command not found")
        ?.need?.id
    ).toBe("docx")
    expect(
      missingDependency("ModuleNotFoundError: No module named 'openpyxl'")?.need
        ?.id
    ).toBe("pythonOffice")
    expect(
      missingDependency("Error: Cannot find module 'pptxgenjs'")?.need?.id
    ).toBe("nodeOffice")
    expect(
      missingDependency(
        "ModuleNotFoundError: No module named 'another_package'"
      )
    ).toEqual({ name: "another_package" })
    expect(missingDependency("file not found: pandas")).toBeUndefined()
  })
})
