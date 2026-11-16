import type { BillingDecimal } from "@/lib/types"

/**
 * 判断计费余额是否已耗尽
 *
 * 空值表示没有计费账户，不受余额限制
 */
export function isBalanceExhausted(
  balance: BillingDecimal | null | undefined
): boolean {
  if (balance === null || balance === undefined || balance === "") return false
  const amount = Number(balance)
  return Number.isFinite(amount) && amount <= 0
}
