import type { TranslationKey, Translator } from "@/lib/i18n"

const RUN_ERROR_MESSAGES: Record<string, TranslationKey> = {
  billing_price_missing: "billing.priceMissing",
  billing_balance_insufficient: "billing.balanceInsufficient",
}

/**
 * 后端错误码优先走本地化文案，未知错误码保留后端原文
 */
export function runErrorMessage(
  code: unknown,
  fallback: string,
  translate: Translator
): string {
  if (typeof code !== "string" || !Object.hasOwn(RUN_ERROR_MESSAGES, code)) {
    return fallback
  }
  return translate(RUN_ERROR_MESSAGES[code]!)
}
