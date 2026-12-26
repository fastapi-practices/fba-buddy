import { expect, it, vi } from "vitest"
import { DESKTOP_CHANNELS as channels } from "../src/shared/desktop"
import { registerSandboxIpc } from "./sandbox-session"

const { handlers, confirm, run } = vi.hoisted(() => ({
  handlers: new Map<
    string,
    (event: unknown, payload: unknown) => Promise<unknown>
  >(),
  confirm: vi.fn(),
  run: vi.fn(),
}))
vi.mock("electron", () => ({
  app: { on: vi.fn(), getLocale: () => "zh" },
  dialog: { showMessageBox: confirm },
  ipcMain: {
    handle: (channel: string, handler: never) => handlers.set(channel, handler),
  },
  BrowserWindow: { fromWebContents: () => ({ isDestroyed: () => false }) },
}))
vi.mock("./local-sandbox", () => ({
  validLocalCommand: () => true,
  runLocalSandbox: run,
}))

it("binds approval to the account, conversation and permissions and stops on failure", async () => {
  const reset = registerSandboxIpc(
    () => {},
    (source) => source
  )
  const event = { sender: { id: 1 } }
  const request = {
    source: { backendUrl: "https://example.invalid", accountId: "1" },
    command: "echo ok",
    conversationId: "a",
    network: false,
    tools: false,
    heavy: false,
    expiresAt: Math.floor(Date.now() / 1000) + 600,
    requestId: "1".repeat(32),
    pickFolder: false,
    approvedOnly: false,
  }
  const invoke = (overrides: Partial<typeof request>) =>
    handlers.get(channels.runLocalSandbox)!(event, { ...request, ...overrides })
  const next = { approvedOnly: true, requestId: "2".repeat(32) }
  confirm.mockResolvedValue({ response: 2 })
  run.mockResolvedValueOnce("exit 0\nok").mockResolvedValueOnce("exit 1\nerror")
  try {
    await expect(invoke({})).resolves.toMatchObject({ share: true })
    await expect(invoke({})).rejects.toThrow()
    await expect(invoke({ ...next, conversationId: "b" })).resolves.toBeNull()
    await expect(
      invoke({ ...next, source: { ...request.source, accountId: "2" } })
    ).resolves.toBeNull()
    await expect(invoke({ ...next, network: true })).resolves.toBeNull()
    await expect(invoke(next)).resolves.toMatchObject({
      share: false,
      failed: true,
    })
    await expect(
      invoke({ ...next, requestId: "3".repeat(32) })
    ).resolves.toBeNull()
    expect(confirm).toHaveBeenCalledOnce()
    expect(run).toHaveBeenCalledTimes(2)
    expect(run.mock.calls[0][1]).toEqual(run.mock.calls[1][1])
  } finally {
    reset()
  }
})
