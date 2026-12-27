export const runtimeGroups = {
  core: ["python", "node", "uv"],
  commands: ["bgrep", "rg", "git", "docx"],
  office: ["pythonOffice", "nodeOffice"],
} as const

export type RuntimeId =
  (typeof runtimeGroups)[keyof typeof runtimeGroups][number]

export function runtimeIdsFor(
  platform: string,
  darwinMajor: number
): RuntimeId[] {
  // bgrep 的 macOS 发行包仅支持 Apple Silicon 和 macOS 15 (Darwin 24) 及以上
  const useRipgrep =
    platform === "darwin-x64" ||
    (platform === "darwin-arm64" && darwinMajor < 24)
  return Object.values(runtimeGroups)
    .flat()
    .filter((id) => id !== (useRipgrep ? "bgrep" : "rg"))
}

export function isBundledRuntime(id: RuntimeId) {
  return id === "uv" || id === "bgrep" || id === "rg"
}

export const runtimeNames: Record<RuntimeId, string> = {
  python: "Python",
  node: "Node.js",
  uv: "uv",
  bgrep: "bgrep",
  rg: "ripgrep",
  git: "Git",
  docx: "docx-cli",
  pythonOffice: "Python",
  nodeOffice: "Node.js",
}

export const runtimeParents = {
  pythonOffice: "python",
  nodeOffice: "node",
} as const

export type RuntimeItem = {
  id: RuntimeId
  source:
    "bundled" | "managed" | "system" | "missing" | "broken" | "unsupported"
  version: string
  installed?: string
  requiredBy?: keyof typeof runtimeParents
}

export type RuntimeRequest =
  | { action: "list" }
  | {
      action: "install" | "remove" | "reveal"
      id: RuntimeId
    }
