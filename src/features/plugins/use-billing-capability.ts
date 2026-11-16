import { useQuery } from "@tanstack/react-query"

import { getBillingCurrency } from "@/api/billing"
import {
  classifyOptionalPluginError,
  type OptionalPluginState,
} from "@/api/plugin-capabilities"
import { queryKeys } from "@/api/query-keys"
import { useAccountSourceStore } from "@/lib/account-source"

const CAPABILITY_STALE_MS = 60_000
const BILLING_PLUGIN_NAME = "ai_buddy_billing"

export type BillingCapabilityState = OptionalPluginState | "checking"

export function useBillingCapability() {
  const epoch = useAccountSourceStore((state) => state.epoch)
  const query = useQuery({
    queryKey: queryKeys.billingCurrency(epoch),
    queryFn: getBillingCurrency,
    retry: false,
    staleTime: CAPABILITY_STALE_MS,
  })
  const errorState = query.error
    ? classifyOptionalPluginError(query.error, BILLING_PLUGIN_NAME)
    : null
  const state: BillingCapabilityState = errorState
    ? errorState
    : query.data
      ? "available"
      : "checking"

  return { ...query, state }
}
