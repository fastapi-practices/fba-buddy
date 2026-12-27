import { useQuery } from "@tanstack/react-query"

import { getBillingQuote, listBillingBudgets } from "@/api/billing"
import { queryKeys } from "@/api/query-keys"
import { useAccountSourceStore } from "@/lib/account-source"
import { openSettings } from "@/app/navigation"
import { Button } from "@/components/ui/button"
import { useComposerStore } from "@/features/chat/composer-store"
import { requiresTopUp } from "@/features/chat/billing-balance"
import { useBillingBalance } from "@/features/chat/use-billing-balance"
import { formatBillingAmount } from "@/features/settings/billing-format"
import { useBillingOptions } from "@/features/settings/use-billing-options"
import { useT } from "@/hooks/use-t"

export function ComposerBillingNotice() {
  const t = useT()
  const { currency } = useBillingOptions()
  const epoch = useAccountSourceStore((state) => state.epoch)
  const providerId = useComposerStore((state) => state.provider_id)
  const modelId = useComposerStore((state) => state.model_id)
  const selected = providerId > 0 && !!modelId
  const quote = useQuery({
    queryKey: queryKeys.billingQuote(epoch, providerId, modelId),
    queryFn: () => getBillingQuote(providerId, modelId),
    enabled: !!currency && selected,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  })
  const account = useBillingBalance(
    !!currency && selected && !!quote.data?.requires_balance
  )
  const budgets = useQuery({
    queryKey: queryKeys.billingBudgets(epoch),
    queryFn: listBillingBudgets,
    enabled: !!currency,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  })
  if (!currency) return null
  let notice
  const balance = account.data === null ? null : account.data?.balance
  if (selected && quote.data === null) {
    notice = t("billing.priceMissing")
  } else if (selected && requiresTopUp(quote.data, balance)) {
    notice = t("billing.balanceExhausted", {
      balance: formatBillingAmount(balance ?? 0, currency),
    })
  } else if (budgets.data?.some((item) => item.exhausted)) {
    notice = t("billing.exhaustedHint")
  } else if (budgets.data?.some((item) => item.warning)) {
    notice = t("billing.warningHint")
  } else return null
  return (
    <div
      data-slot="composer-billing-notice"
      className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      <span className="flex-1">{notice}</span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => openSettings("billing")}
      >
        {t("billing.openBillingSettings")}
      </Button>
    </div>
  )
}
