import { queryOptions, useQuery } from "@tanstack/react-query"

import {
  getBillingCurrency,
  getClientOptions,
  openBillingAccount,
} from "@/api/billing"
import { queryKeys } from "@/api/query-keys"
import { useAccountSourceStore } from "@/lib/account-source"

const BILLING_STALE_MS = 60_000

export function billingOptionsQuery(epoch: number) {
  return queryOptions({
    queryKey: queryKeys.billingOptions(epoch),
    queryFn: async ({ client, signal }) => {
      const options = await getClientOptions()
      signal.throwIfAborted()
      if (options.billing !== true) return null
      // 账户缓存随登录账号切换而清空，刷新展示单位时复用已开通的账户
      await client.ensureQueryData({
        queryKey: queryKeys.billingAccount(epoch),
        queryFn: openBillingAccount,
        gcTime: Infinity,
      })
      signal.throwIfAborted()
      return getBillingCurrency()
    },
    retry: 1,
    staleTime: BILLING_STALE_MS,
  })
}

export function useBillingOptions({ refresh = false } = {}) {
  const epoch = useAccountSourceStore((state) => state.epoch)
  const query = useQuery({
    ...billingOptionsQuery(epoch),
    refetchInterval: (query) =>
      refresh && query.state.data !== null ? BILLING_STALE_MS : false,
  })
  return {
    currency: query.isSuccess ? query.data : null,
    isPending: query.isPending,
  }
}
