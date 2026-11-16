import { describe, expect, it } from "vitest"

import { ApiError } from "@/api/http"
import { classifyOptionalPluginError } from "@/api/plugin-capabilities"

describe("classifyOptionalPluginError", () => {
  it("distinguishes missing, disabled, and unavailable plugins", () => {
    expect(
      classifyOptionalPluginError(new ApiError(404, "Not Found"), "demo")
    ).toBe("missing")
    expect(
      classifyOptionalPluginError(
        new ApiError(500, "插件 demo 未启用，请联系系统管理员"),
        "demo"
      )
    ).toBe("disabled")
    expect(
      classifyOptionalPluginError(new ApiError(500, "Server Error"), "demo")
    ).toBe("unavailable")
    expect(classifyOptionalPluginError(new Error("offline"), "demo")).toBe(
      "unavailable"
    )
  })
})
