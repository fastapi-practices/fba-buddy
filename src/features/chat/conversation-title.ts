import { fromMarkdown } from "mdast-util-from-markdown"

import { parseDirectiveText } from "./directive-formatter"

type TitleNode = ReturnType<typeof fromMarkdown>["children"][number]

function titleText(node: TitleNode): string {
  switch (node.type) {
    case "text":
      return node.value.replace(/~~([^~\n]+)~~/g, "$1")
    case "inlineCode":
    case "code":
      return node.value
    case "image":
    case "imageReference":
      return node.alt ?? ""
    case "break":
      return " "
    case "link":
      if (node.url.startsWith("fba-citation://")) return ""
  }
  if (!("children" in node)) return ""
  const block = ["list", "listItem", "blockquote"].includes(node.type)
  return node.children.map(titleText).join(block ? " " : "")
}

export function conversationTitleText(raw: string | null | undefined) {
  const title = raw?.trim() ?? ""
  // 普通标题直接显示，避免每次加载会话列表都解析整页 Markdown
  if (!/[:\n\r*_~`[<>]|^(?:#{1,6}|[-+]|\d+[.)])\s/.test(title)) {
    return title.replace(/\s+/g, " ")
  }

  // 自动标题可能在技能名或属性中间截断，只保留可读的名称作为兜底
  const source = title.replace(
    /:skill\[([^\]\n]+)(?:\]\{[^}\n]*)?$/,
    ":skill[$1]"
  )
  let skill = ""
  const body = parseDirectiveText(source)
    .map((segment) => {
      if (segment.kind === "text") return segment.text
      if (segment.type !== "skill") return segment.label
      skill = segment.label
      return ""
    })
    .join("")
    .trim()

  // 引用和代码块常出现在问题之前，优先使用第一段正文
  let fallback = ""
  const content = source.startsWith(":skill[")
    ? body.replace(/^[：:]\s*/, "")
    : body
  for (const node of fromMarkdown(content).children) {
    const text = titleText(node).replace(/\s+/g, " ").trim()
    if (!text) continue
    if (node.type !== "blockquote" && node.type !== "code") return text
    fallback ||= text
  }
  return fallback || skill
}
