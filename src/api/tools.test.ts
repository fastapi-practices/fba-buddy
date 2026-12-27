import { expect, it, vi } from "vitest"
import { apiRequest } from "@/api/http"
import { listPermissionProfiles } from "@/api/tools"

vi.mock("@/api/http", () => ({ apiRequest: vi.fn() }))

it("keeps enabled permission profiles in server order without rounding IDs", async () => {
  const active = { id: "9007199254740993", name: "平衡", status: 1 }
  const custom = { id: 7, name: "只读", status: 1 }
  vi.mocked(apiRequest).mockResolvedValueOnce([
    active,
    { id: 4, name: "已停用", status: 0 },
    { id: Number.MAX_SAFE_INTEGER + 1, name: "无效", status: 1 },
    custom,
  ])
  expect(await listPermissionProfiles()).toEqual([active, custom])
  expect(apiRequest).toHaveBeenCalledWith(
    "/permission-profiles/all",
    expect.anything()
  )
})
