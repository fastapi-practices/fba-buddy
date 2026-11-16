import { afterEach, expect, it, vi } from "vitest"

import { apiRequest } from "@/api/http"
import { getBillingAccount, getBillingCurrency } from "@/api/billing"

vi.mock("@/api/http", () => ({ apiRequest: vi.fn() }))
afterEach(() => vi.resetAllMocks())

it("reads the billing account without surfacing a global error", async () => {
  // 没开通计费账户时后端返回 404 计费账户不存在，这属于正常状态
  vi.mocked(apiRequest).mockResolvedValue({ balance: "0" })
  await getBillingAccount()
  expect(apiRequest).toHaveBeenCalledWith("/ai-buddy-billing/accounts/me", {
    silent: true,
  })
})

it("probes the billing currency without surfacing a global error", async () => {
  vi.mocked(apiRequest).mockResolvedValue({ code: "USD" })
  await getBillingCurrency()
  expect(apiRequest).toHaveBeenCalledWith("/ai-buddy-billing/currency", {
    silent: true,
  })
})
