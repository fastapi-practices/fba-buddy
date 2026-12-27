export type PermissionProfileId = number | `${bigint}`

export type PermissionProfile = {
  id: PermissionProfileId
  name: string
  description: string | null
  status: 0 | 1
}

export type WebSearchAvailability = {
  available: boolean
  requires_tools: boolean
}

export type McpItem = {
  id: number
  category?: string | null
  icon?: string | null
  can_clone?: boolean
  sort?: number
  name: string
  description: string | null
  type: number
  command?: string | null
  url?: string | null
  headers?: Record<string, string> | null
  args?: string[] | null
  env?: Record<string, string> | null
  timeout?: number
  read_timeout?: number
  tool_prefix?: string | null
  include_instructions?: boolean
  user_id?: number
}

export type McpWriteBody = {
  name: string
  type: number
  description?: string | null
  command?: string | null
  url?: string | null
  headers?: Record<string, string> | null
  args?: string[] | null
  env?: Record<string, string> | null
  timeout?: number
  read_timeout?: number
  tool_prefix?: string | null
  include_instructions?: boolean
}

export type QuickPhraseItem = {
  id: number
  title: string
  content: string
  sort: number
  user_id?: number
}

export type QuickPhraseWriteBody = {
  title: string
  content: string
  sort?: number
}
