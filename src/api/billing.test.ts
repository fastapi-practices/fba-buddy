import { afterEach, expect, it, vi } from "vitest"

import { apiRequest } from "@/api/http"
import { getBillingAccount, getBillingOptions } from "@/api/billing"

vi.mock("@/api/http", () => ({ apiRequest: vi.fn() }))
afterEach(() => vi.resetAllMocks())

it("distinguishes an unopened account from a zero balance during startup", async () => {
  vi.mocked(apiRequest)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ balance: "0" })
  await expect(getBillingAccount()).resolves.toBeNull()
  await expect(getBillingAccount()).resolves.toEqual({ balance: "0" })
  expect(apiRequest).toHaveBeenCalledWith("/ai-buddy-billing/accounts/me", {
    silent: true,
  })
})

it("does not contact billing unless the server offers it", async () => {
  vi.mocked(apiRequest).mockResolvedValue({ billing: false })
  await expect(getBillingOptions()).resolves.toBeNull()
  expect(apiRequest).toHaveBeenCalledExactlyOnceWith(
    "/ai-buddy/client-options",
    {
      silent: true,
    }
  )
})

it("loads the display currency when billing is available", async () => {
  vi.mocked(apiRequest)
    .mockResolvedValueOnce({ billing: true })
    .mockResolvedValueOnce({ code: "USD" })
  await expect(getBillingOptions()).resolves.toEqual({
    code: "USD",
  })
  expect(apiRequest).toHaveBeenCalledTimes(2)
  expect(apiRequest).toHaveBeenCalledWith("/ai-buddy-billing/currency", {
    silent: true,
  })
})
