import type { TranslationKey } from "@/lib/i18n"
import { i18nSearchBlob } from "@/lib/i18n"

const SETTINGS_SECTION_IDS = [
  "general",
  "display",
  "shortcuts",
  "models",
  "assistant",
  "billing",
  "memories",
  "archived",
  "environment",
] as const

export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number]

export type SettingsNavGroupId = "application" | "ai" | "data" | "system"

export type SettingsNavItem = {
  id: SettingsSectionId
  group: SettingsNavGroupId
  label: TranslationKey
  pageTitle?: TranslationKey
  description: TranslationKey
}

export type SettingsNavAvailability = {
  runtimeTools?: boolean
  billing?: boolean
}

export const SETTINGS_NAV_GROUPS: ReadonlyArray<{
  id: SettingsNavGroupId
  label: TranslationKey
}> = [
  { id: "application", label: "settings.group.application" },
  { id: "ai", label: "settings.group.ai" },
  { id: "data", label: "settings.group.data" },
  { id: "system", label: "settings.group.system" },
]

const SETTINGS_NAV_ITEMS: readonly SettingsNavItem[] = [
  {
    id: "general",
    group: "application",
    label: "common.general",
    description: "common.generalSettingsDescription",
  },
  {
    id: "display",
    group: "application",
    label: "common.appearance",
    description: "common.modeThemeColorsFontsFontSizesAndContrast",
  },
  {
    id: "shortcuts",
    group: "application",
    label: "common.shortcuts",
    description: "common.seeTheKeyboardShortcutsCurrentlyAvailable",
  },
  {
    id: "models",
    group: "ai",
    label: "models.providerManagement",
    description: "common.connectProvidersAndModelsWithYourOwnKeys",
  },
  {
    id: "assistant",
    group: "ai",
    label: "common.aiSettings",
    description: "common.advisorModelAndMcpWriteConfirmation",
  },
  {
    id: "billing",
    group: "ai",
    label: "common.usageAndBilling",
    description: "common.usageBillingDescription",
  },
  {
    id: "memories",
    group: "data",
    label: "common.memory",
    description: "hints.longTermMemoriesTheAssistantWroteViewOrDeleteThem",
  },
  {
    id: "archived",
    group: "data",
    label: "navigation.archivedChats",
    pageTitle: "common.archivedChats",
    description: "common.archivedConversationsRestoreOrDeleteThem",
  },
  {
    id: "environment",
    group: "system",
    label: "runtimes.title",
    description: "runtimes.description",
  },
]

export function normalizeSettingsSection(value: unknown): SettingsSectionId {
  return (
    SETTINGS_SECTION_IDS.find((candidate) => candidate === value) ?? "general"
  )
}

export function getSettingsNavItem(id: SettingsSectionId): SettingsNavItem {
  const item = SETTINGS_NAV_ITEMS.find((candidate) => candidate.id === id)
  return item ?? SETTINGS_NAV_ITEMS[0]
}

export function filterSettingsNavItems(
  query: string,
  availability: SettingsNavAvailability = {}
): SettingsNavItem[] {
  const visibleItems = SETTINGS_NAV_ITEMS.filter(
    (item) =>
      (item.id !== "billing" || availability.billing === true) &&
      (item.id !== "environment" || availability.runtimeTools === true)
  )
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return [...visibleItems]
  }
  return visibleItems.filter((item) => {
    return i18nSearchBlob(
      item.label,
      item.pageTitle,
      item.description
    ).includes(needle)
  })
}
