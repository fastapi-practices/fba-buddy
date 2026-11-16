import { describe, expect, it } from "vitest"

import type { TranslationKey } from "@/lib/i18n"
import { runErrorMessage } from "./run-error-messages"

const translate = (key: TranslationKey) => `translated:${key}`

describe("runErrorMessage", () => {
  it("localizes known backend codes", () => {
    expect(
      runErrorMessage("billing_balance_insufficient", "backend text", translate)
    ).toBe("translated:billing.balanceInsufficient")
  })

  it("keeps the backend text for unknown or missing codes", () => {
    expect(runErrorMessage("model_rate_limit", "backend text", translate)).toBe(
      "backend text"
    )
    expect(runErrorMessage(undefined, "backend text", translate)).toBe(
      "backend text"
    )
    expect(runErrorMessage(400, "backend text", translate)).toBe("backend text")
  })
})
