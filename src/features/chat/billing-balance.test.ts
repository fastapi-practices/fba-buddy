import { describe, expect, it } from "vitest"

import { isBalanceExhausted, requiresTopUp } from "./billing-balance"

describe("isBalanceExhausted", () => {
  it("respects the current user’s balance requirement", () => {
    const paid = { requires_balance: true, exempt: false }
    expect(requiresTopUp(paid, null)).toBe(true)
    expect(requiresTopUp(paid, 0)).toBe(true)
    expect(requiresTopUp(paid, "0.01")).toBe(false)
    expect(requiresTopUp(paid, undefined)).toBe(false)
    expect(requiresTopUp({ requires_balance: false, exempt: true }, 0)).toBe(
      false
    )
    expect(requiresTopUp({ requires_balance: false, exempt: false }, 0)).toBe(
      false
    )
    expect(requiresTopUp(null, null)).toBe(false)
  })

  it("blocks only when the balance is not positive", () => {
    expect(isBalanceExhausted("0")).toBe(true)
    expect(isBalanceExhausted(0)).toBe(true)
    expect(isBalanceExhausted(-1.5)).toBe(true)
    expect(isBalanceExhausted("0.00000001")).toBe(false)
    expect(isBalanceExhausted(10)).toBe(false)
  })

  it("ignores values that are not finite numbers", () => {
    expect(isBalanceExhausted("abc")).toBe(false)
    expect(isBalanceExhausted(Number.NaN)).toBe(false)
  })
})
