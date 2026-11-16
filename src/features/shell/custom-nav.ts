import {
  BotIcon,
  GraduationCapIcon,
  PlugIcon,
  QuoteIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react"

import { appPaths } from "@/app/location"
import type { TranslationKey } from "@/lib/i18n"

/* 资源入口下的成员：快捷指令、助手、专家、技能与 MCP，内置与自建都在这里 */
export type CustomNavId = "phrase" | "assistant" | "expert" | "skill" | "mcp"

export const CUSTOM_NAV_ENTRIES: ReadonlyArray<{
  id: CustomNavId
  label: TranslationKey
  icon: LucideIcon
  path: string
}> = [
  {
    id: "phrase",
    label: "common.quickPhrases",
    icon: QuoteIcon,
    path: appPaths().workspace("phrase"),
  },
  {
    id: "assistant",
    label: "common.assistant",
    icon: BotIcon,
    path: appPaths().assistants("assistant"),
  },
  {
    id: "expert",
    label: "common.experts",
    icon: GraduationCapIcon,
    path: appPaths().assistants("expert"),
  },
  {
    id: "skill",
    label: "common.skills",
    icon: SparklesIcon,
    path: appPaths().workspace("skill"),
  },
  {
    id: "mcp",
    label: "common.mcp",
    icon: PlugIcon,
    path: appPaths().workspace("mcp"),
  },
]
