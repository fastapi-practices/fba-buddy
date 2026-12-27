import { describe, expect, it } from "vitest"

import { conversationTitleText } from "./conversation-title"

describe("conversationTitleText", () => {
  it("keeps the subject and readable labels without skill metadata or link targets", () => {
    const title =
      ":skill[发布检查]{name=41}：# 核对 **发布** [清单](https://example.com/a_(b)) 和 :file[说明.md]{id=9}"
    expect(conversationTitleText(title)).toBe("核对 发布 清单 和 说明.md")
  })

  it("prefers the question over quoted context and preserves technical names", () => {
    const title = "> 引用的原文\n\nC# 中的 `foo_bar` 与 --dry-run\n\n更多细节"
    expect(conversationTitleText(title)).toBe("C# 中的 foo_bar 与 --dry-run")
  })

  it("falls back to the skill label even if the server cut off its attributes", () => {
    expect(conversationTitleText(":skill[发布检查]{name=41}")).toBe("发布检查")
    expect(conversationTitleText(":skill[发布检查]{name=4")).toBe("发布检查")
  })
})
