import { useQuery } from "@tanstack/react-query"

import { getBillingOptions } from "@/api/billing"
import { queryKeys } from "@/api/query-keys"
import { useAccountSourceStore } from "@/lib/account-source"

const BILLING_STALE_MS = 60_000

export function useBillingOptions() {
  const epoch = useAccountSourceStore((state) => state.epoch)
  const query = useQuery({
    queryKey: queryKeys.billingOptions(epoch),
    queryFn: getBillingOptions,
    retry: false,
    staleTime: BILLING_STALE_MS,
    refetchInterval: (query) => (query.state.data ? BILLING_STALE_MS : false),
  })
  return {
    currency: query.isSuccess ? query.data : null,
    isPending: query.isPending,
  }
}
