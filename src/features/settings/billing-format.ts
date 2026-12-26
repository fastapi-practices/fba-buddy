import type { BillingCurrency, BillingDecimal } from "@/lib/types"

const AMOUNT_LOCALE = "en-US"
const EMPTY_VALUE = "-"

export function formatBillingAmount(
  value: BillingDecimal | null | undefined,
  currency: BillingCurrency
): string {
  if (value === null || value === undefined || value === "") return EMPTY_VALUE
  const rate = Number(currency.rate)
  const amount = Number(value) * rate
  if (!Number.isFinite(amount) || rate <= 0) return EMPTY_VALUE
  const sign = amount < 0 ? "-" : ""
  const decimals = Math.max(0, Math.trunc(currency.decimals))
  const formatted = Math.abs(amount).toLocaleString(AMOUNT_LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  const symbol = currency.symbol.trim() || currency.code.trim()
  return currency.symbol_position === "suffix"
    ? `${sign}${formatted} ${symbol}`
    : `${sign}${symbol}${formatted}`
}

export function formatBillingTokens(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY_VALUE
  }
  return value.toLocaleString(AMOUNT_LOCALE)
}

export function formatBillingPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY_VALUE
  }
  return `${Number((value * 100).toFixed(1))}%`
}
