import { useEffect } from "react"

import { appPaths } from "@/app/location"
import { appNavigate } from "@/app/navigation"
import { useAppLocation } from "@/app/use-app-location"
import { ArchivedChatsSettings } from "@/features/settings/archived-chats-settings"
import { AssistantSettings } from "@/features/settings/assistant-settings"
import { BillingSettings } from "@/features/settings/billing-settings"
import { ModelSettings } from "@/features/settings/model-settings"
import { DisplaySettings } from "@/features/settings/display-settings"
import { RuntimeSettings } from "@/features/settings/runtime-settings"
import { GeneralSettings } from "@/features/settings/general-settings"
import { ShortcutSettings } from "@/features/settings/shortcut-settings"
import type { SettingsSectionId } from "@/features/settings/settings-nav"
import { MemorySettings } from "@/features/settings/memory-settings"
import { useBillingOptions } from "@/features/settings/use-billing-options"
import type { BillingCurrency } from "@/lib/types"

export function SettingsPage() {
  const settingsSection = useAppLocation().settingsSection
  const { currency, isPending } = useBillingOptions()
  const effectiveSection =
    settingsSection === "billing" && !currency ? "general" : settingsSection

  useEffect(() => {
    if (settingsSection === "billing" && !isPending && !currency) {
      appNavigate(appPaths().settings("general"), { replace: true })
    }
  }, [currency, isPending, settingsSection])

  return (
    /* 滚动放到整幅面板，滚动条贴窗口右缘，列底边距由内列自带 */
    <div
      data-slot="settings-page"
      className="app-content-surface h-full overflow-y-auto"
    >
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 pt-6 pb-8 sm:px-10 sm:pt-8">
        <SettingsSection
          key={effectiveSection}
          billingOptions={currency}
          section={effectiveSection}
        />
      </div>
    </div>
  )
}

function SettingsSection({
  billingOptions,
  section,
}: {
  billingOptions: BillingCurrency | null
  section: SettingsSectionId
}) {
  if (section === "display") {
    return <DisplaySettings />
  }
  if (section === "environment" && window.buddyDesktop?.runtimeTools) {
    return <RuntimeSettings tools={window.buddyDesktop.runtimeTools} />
  }
  if (section === "shortcuts") {
    return <ShortcutSettings />
  }
  if (section === "assistant") {
    return <AssistantSettings />
  }
  if (section === "models") {
    return <ModelSettings />
  }
  if (section === "billing" && billingOptions) {
    return <BillingSettings currency={billingOptions} />
  }
  if (section === "memories") {
    return <MemorySettings />
  }
  if (section === "archived") {
    return <ArchivedChatsSettings />
  }
  return <GeneralSettings />
}
