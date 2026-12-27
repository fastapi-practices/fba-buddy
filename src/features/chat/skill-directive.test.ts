import { describe, expect, it } from "vitest"
import {
  composeDirectiveText,
  parseDirectiveText,
  splitComposerDirectives,
} from "@/features/chat/directive-formatter"
import { replaceSkillDirective, skillRefFromText } from "./workspace-ref"

describe("skill Directive text in user messages", () => {
  it("keeps the selected skill separate from editable text and removes it as a unit", () => {
    const draft = replaceSkillDirective("检查发布", 17, "核对 [API]")
    const { references, body } = splitComposerDirectives(draft)
    expect(references).toMatchObject([
      { type: "skill", id: "17", label: "核对 [API]" },
    ])
    expect(body).toBe("检查发布")
    expect(composeDirectiveText(references, body + "\n第二行")).toBe(
      draft + "\n第二行"
    )
    expect(composeDirectiveText([], body)).toBe("检查发布")
  })

  it("keeps the skill identity when its name and id are identical", () => {
    const text = replaceSkillDirective("", 8, "8")
    const { references, body } = splitComposerDirectives(text)
    expect(body).toBe("")
    expect(
      skillRefFromText(composeDirectiveText(references, "帮我写"))
    ).toEqual({ kind: "skill", id: 8 })
  })

  it("parses composer Directive text into a skill chip plus remaining text", () => {
    const segments = parseDirectiveText(":skill[摘要]{name=17} 帮我写")
    expect(segments).toEqual(
      expect.arrayContaining([
        {
          kind: "mention",
          type: "skill",
          id: "17",
          label: "摘要",
        },
      ])
    )
    expect(
      segments.some(
        (segment) => segment.kind === "text" && segment.text.includes("帮我写")
      )
    ).toBe(true)
  })
})
