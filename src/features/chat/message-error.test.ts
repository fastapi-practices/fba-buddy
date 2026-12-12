import { describe, expect, it } from "vitest"

import {
  errorMessageFromStatus,
  formatErrorDetail,
  hasErrorDetail,
  threadErrorPayload,
  visibleAssistantContent,
} from "@/features/chat/message-error"

describe("visibleAssistantContent", () => {
  it("keeps partial stream text next to a separate error", () => {
    expect(
      visibleAssistantContent({
        status: "error",
        content: "已经写了一半",
        error: "上游超时",
      })
    ).toBe("已经写了一半")
  })

  it("hides content that is only the backend error text", () => {
    expect(
      visibleAssistantContent({
        status: "error",
        content: "生成失败",
        error: "生成失败",
      })
    ).toBe("")
  })
})

describe("threadErrorPayload", () => {
  it("keeps a plain error string when there is no detail", () => {
    expect(threadErrorPayload({ error: "上游超时" })).toBe("上游超时")
  })

  it("puts the display message on top of backend error detail", () => {
    expect(
      threadErrorPayload({
        error: "Invalid request",
        errorDetail: { type: "UserError", message: "ignored" },
      })
    ).toEqual({
      type: "UserError",
      message: "Invalid request",
    })
  })
})

describe("errorMessageFromStatus", () => {
  it("reads a string or a backend message field", () => {
    expect(errorMessageFromStatus("上游超时")).toBe("上游超时")
    expect(errorMessageFromStatus({ message: "Invalid request" })).toBe(
      "Invalid request"
    )
  })
})

describe("hasErrorDetail", () => {
  it("is false for a plain message", () => {
    expect(hasErrorDetail("上游超时")).toBe(false)
    expect(hasErrorDetail({ message: "上游超时" })).toBe(false)
  })

  it("is true when backend detail has more than the message", () => {
    expect(
      hasErrorDetail({
        message: "Invalid request",
        type: "UserError",
        status_code: 400,
      })
    ).toBe(true)
  })
})

describe("formatErrorDetail", () => {
  it("pretty-prints backend detail without repeating the message", () => {
    expect(
      formatErrorDetail({
        message: "Invalid request",
        type: "UserError",
        body: { msg: "too long" },
      })
    ).toBe(
      JSON.stringify(
        {
          type: "UserError",
          body: { msg: "too long" },
        },
        null,
        2
      )
    )
  })
})
