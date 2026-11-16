import { useEffect } from "react"

import { appPaths } from "@/app/location"
import { appNavigate } from "@/app/navigation"
import { useAppLocation } from "@/app/use-app-location"
import { ArchivedChatsSettings } from "@/features/settings/archived-chats-settings"
import { AssistantSettings } from "@/features/settings/assistant-settings"
import { BillingSettings } from "@/features/settings/billing-settings"
import { ModelSettings } from "@/features/settings/model-settings"
import { DisplaySettings } from "@/features/settings/display-settings"
import { GeneralSettings } from "@/features/settings/general-settings"
import { RuntimeEnvironmentSettings } from "@/features/settings/runtime-environment-settings"
import { WorktreeSettings } from "@/features/settings/worktree-settings"
import { ShortcutSettings } from "@/features/settings/shortcut-settings"
import type { SettingsSectionId } from "@/features/settings/settings-nav"
import { MemorySettings } from "@/features/settings/memory-settings"
import { useBillingCapability } from "@/features/plugins/use-billing-capability"
import type { BillingCurrency } from "@/lib/types"

export function SettingsPage() {
  const settingsSection = useAppLocation().settingsSection
  const billing = useBillingCapability()
  const billingAvailable =
    billing.state === "available" && billing.data !== undefined
  const effectiveSection =
    settingsSection === "billing" && !billingAvailable
      ? "general"
      : settingsSection

  useEffect(() => {
    if (
      settingsSection === "billing" &&
      billing.state !== "checking" &&
      billing.state !== "available"
    ) {
      appNavigate(appPaths().settings("general"), { replace: true })
    }
  }, [billing.state, settingsSection])

  return (
    /* 滚动放到整幅面板，滚动条贴窗口右缘，列底边距由内列自带 */
    <div
      data-slot="settings-page"
      className="app-content-surface h-full overflow-y-auto"
    >
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 pt-6 pb-8 sm:px-10 sm:pt-8">
        <SettingsSection
          key={effectiveSection}
          billingCurrency={billing.data}
          section={effectiveSection}
        />
      </div>
    </div>
  )
}

function SettingsSection({
  billingCurrency,
  section,
}: {
  billingCurrency?: BillingCurrency
  section: SettingsSectionId
}) {
  if (section === "environment") return <RuntimeEnvironmentSettings />
  if (section === "worktrees") return <WorktreeSettings />
  if (section === "display") {
    return <DisplaySettings />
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
  if (section === "billing" && billingCurrency) {
    return <BillingSettings currency={billingCurrency} />
  }
  if (section === "memories") {
    return <MemorySettings />
  }
  if (section === "archived") {
    return <ArchivedChatsSettings />
  }
  return <GeneralSettings />
}
