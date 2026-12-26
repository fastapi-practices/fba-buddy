import { describe, expect, it } from "vitest"

import {
  formatBillingAmount,
  formatBillingPercent,
  formatBillingTokens,
} from "./billing-format"

const USD = {
  settlement_currency: "USD",
  code: "USD",
  symbol: "$",
  symbol_position: "prefix",
  rate: 1,
  decimals: 2,
} as const

describe("formatBillingAmount", () => {
  it("converts settlement amounts with the display currency settings", () => {
    expect(formatBillingAmount("1.5", USD)).toBe("$1.50")
    expect(
      formatBillingAmount(0.0012, {
        ...USD,
        symbol: "¥",
        rate: "7.2",
        decimals: 4,
      })
    ).toBe("¥0.0086")
    expect(formatBillingAmount(-2.5, USD)).toBe("-$2.50")
    expect(
      formatBillingAmount("-10", {
        ...USD,
        code: "PTS",
        symbol: "积分",
        symbol_position: "suffix",
        rate: "1000",
        decimals: 0,
      })
    ).toBe("-10,000 积分")
    expect(formatBillingAmount(0, USD)).toBe("$0.00")
  })

  it("returns a placeholder for missing or invalid values", () => {
    expect(formatBillingAmount(null, USD)).toBe("-")
    expect(formatBillingAmount(undefined, USD)).toBe("-")
    expect(formatBillingAmount("abc", USD)).toBe("-")
    expect(formatBillingAmount(1, { ...USD, rate: "abc" })).toBe("-")
  })
})

describe("formatBillingTokens", () => {
  it("groups digits and keeps zero meaningful", () => {
    expect(formatBillingTokens(1_234_567)).toBe("1,234,567")
    expect(formatBillingTokens(0)).toBe("0")
    expect(formatBillingTokens(null)).toBe("-")
  })
})

describe("formatBillingPercent", () => {
  it("renders ratios as percentages", () => {
    expect(formatBillingPercent(0.8)).toBe("80%")
    expect(formatBillingPercent(0.855)).toBe("85.5%")
    expect(formatBillingPercent(null)).toBe("-")
  })
})
