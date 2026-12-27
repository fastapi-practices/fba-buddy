import { afterEach, expect, it, vi } from "vitest"

import { apiRequest } from "@/api/http"
import { getBillingAccount } from "@/api/billing"
import { queryKeys } from "@/api/query-keys"
import { createAppQueryClient } from "@/app/query-client"
import { billingOptionsQuery } from "@/features/settings/use-billing-options"

vi.mock("@/api/http", () => ({ apiRequest: vi.fn() }))
afterEach(() => vi.resetAllMocks())

it("reads the current balance without opening an account", async () => {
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
  const client = createAppQueryClient()
  vi.mocked(apiRequest).mockResolvedValue({ billing: false })
  await expect(client.fetchQuery(billingOptionsQuery(1))).resolves.toBeNull()
  expect(apiRequest).toHaveBeenCalledExactlyOnceWith(
    "/ai-buddy/client-options",
    {
      silent: true,
    }
  )
})

it("opens the signed-in user's account once and reuses it on currency refresh", async () => {
  const client = createAppQueryClient()
  const options = billingOptionsQuery(1)
  const account = { user_id: "42", balance: "0" }
  vi.mocked(apiRequest)
    .mockResolvedValueOnce({ billing: true })
    .mockResolvedValueOnce(account)
    .mockResolvedValueOnce({ code: "USD" })
    .mockResolvedValueOnce({ billing: true })
    .mockResolvedValueOnce({ code: "CNY" })
  await expect(client.fetchQuery(options)).resolves.toEqual({ code: "USD" })
  expect(apiRequest).toHaveBeenCalledWith("/ai-buddy-billing/accounts/me", {
    method: "PUT",
    silent: true,
  })
  expect(client.getQueryData(queryKeys.billingAccount(1))).toEqual(account)
  await client.invalidateQueries({ queryKey: options.queryKey })
  await expect(client.fetchQuery(options)).resolves.toEqual({ code: "CNY" })
  expect(apiRequest).toHaveBeenCalledTimes(5)
  expect(apiRequest).toHaveBeenCalledWith("/ai-buddy-billing/currency", {
    silent: true,
  })
})
