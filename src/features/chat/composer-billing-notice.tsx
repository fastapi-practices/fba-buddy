import { openSettings } from "@/app/navigation"
import { Button } from "@/components/ui/button"
import { isBalanceExhausted } from "@/features/chat/billing-balance"
import { useBillingBalance } from "@/features/chat/use-billing-balance"
import { useBillingCapability } from "@/features/plugins/use-billing-capability"
import { formatBillingAmount } from "@/features/settings/billing-format"
import { useT } from "@/hooks/use-t"

export function ComposerBillingNotice() {
  const t = useT()
  const capability = useBillingCapability()
  const account = useBillingBalance(capability.state === "available")
  const balance = account.data?.balance
  if (
    capability.state !== "available" ||
    !capability.data ||
    !account.data ||
    !isBalanceExhausted(balance)
  ) {
    return null
  }
  return (
    <div
      data-slot="composer-billing-notice"
      className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      <span className="flex-1">
        {t("billing.balanceExhausted", {
          balance: formatBillingAmount(balance, capability.data),
        })}
      </span>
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
