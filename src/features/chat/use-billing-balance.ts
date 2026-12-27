import { useQuery } from "@tanstack/react-query"

import { getBillingAccount } from "@/api/billing"
import { queryKeys } from "@/api/query-keys"
import { useAccountSourceStore } from "@/lib/account-source"

const BALANCE_STALE_MS = 30_000

export function useBillingBalance(enabled: boolean) {
  const epoch = useAccountSourceStore((state) => state.epoch)
  return useQuery({
    queryKey: queryKeys.billingAccount(epoch),
    queryFn: getBillingAccount,
    enabled,
    retry: false,
    staleTime: BALANCE_STALE_MS,
    refetchInterval: 60_000,
  })
}
