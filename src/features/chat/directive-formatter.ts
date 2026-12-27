export type DirectiveSegment =
  | { kind: "text"; text: string }
  | ({ kind: "mention" } & DirectiveInput)

export type DirectiveInput = {
  type: string
  id: string
  label: string
}

// 名称和 ID 相同时可省略属性，后接链接目标或未闭合的属性时保留原文
const DIRECTIVE =
  /:([\w-]+)\[((?:[^[\]\r\n]|\[[^[\]\r\n]*\])+)\](?:\{([^}\n]*)\}|(?![({[]))/g

function attributes(value: string) {
  const result: Record<string, string> = {}
  for (const match of value.matchAll(
    /([\w-]+)=(?:"([^"\n]*)"|'([^'\n]*)'|([^\s}]+))/g
  )) {
    result[match[1]!] = match[2] ?? match[3] ?? match[4] ?? ""
  }
  return result
}

function readDirective(match: RegExpMatchArray): DirectiveInput {
  const label = match[2]!
  const attrs = attributes(match[3] ?? "")
  return {
    type: match[1]!,
    label,
    id: attrs.name ?? attrs.id ?? attrs.value ?? label,
  }
}

export function parseDirectiveText(text: string): DirectiveSegment[] {
  const segments: DirectiveSegment[] = []
  let end = 0
  for (const match of text.matchAll(DIRECTIVE)) {
    const index = match.index ?? 0
    if (index > end)
      segments.push({ kind: "text", text: text.slice(end, index) })
    segments.push({ kind: "mention", ...readDirective(match) })
    end = index + match[0].length
  }
  if (end < text.length) segments.push({ kind: "text", text: text.slice(end) })
  if (!segments.length) segments.push({ kind: "text", text })
  return segments
}

// 菜单插入的引用位于草稿开头，编辑正文时保留引用原文和分隔符
export function splitComposerDirectives(text: string) {
  const references: (DirectiveInput & { source: string })[] = []
  let offset = 0
  for (const match of text.matchAll(DIRECTIVE)) {
    if (match.index !== offset) break
    references.push({ ...readDirective(match), source: match[0] })
    offset += match[0].length
    if (text[offset] === " ") offset++
  }
  return { references, body: text.slice(offset) }
}

export function composeDirectiveText(
  references: readonly { source: string }[],
  body: string
) {
  const prefix = references.map((ref) => ref.source).join(" ")
  return prefix && body ? `${prefix} ${body}` : prefix || body
}

export function serializeDirective(input: DirectiveInput): string {
  return input.label === input.id
    ? `:${input.type}[${input.label}]`
    : `:${input.type}[${input.label}]{name=${input.id}}`
}
