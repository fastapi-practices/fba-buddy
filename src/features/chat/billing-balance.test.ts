import { describe, expect, it } from "vitest"

import { isBalanceExhausted } from "./billing-balance"

describe("isBalanceExhausted", () => {
  it("treats a missing account as unblocked", () => {
    expect(isBalanceExhausted(null)).toBe(false)
    expect(isBalanceExhausted(undefined)).toBe(false)
    expect(isBalanceExhausted("")).toBe(false)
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
