import type { BillingDecimal, BillingQuote } from "@/lib/types"

/** 未开户等同于余额为零，等待查询时不显示余额提示 */
export function isBalanceExhausted(
  balance: BillingDecimal | null | undefined
): boolean {
  if (balance === null) return true
  if (balance === undefined || balance === "") return false
  const amount = Number(balance)
  return Number.isFinite(amount) && amount <= 0
}

/** 根据当前模型的实际报价判断是否需要提示用户充值 */
export function requiresTopUp(
  quote: BillingQuote | null | undefined,
  balance: BillingDecimal | null | undefined
): boolean {
  return !!quote?.requires_balance && isBalanceExhausted(balance)
}
