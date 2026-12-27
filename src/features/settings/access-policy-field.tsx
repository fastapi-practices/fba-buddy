import { useId } from "react"
import { useQuery } from "@tanstack/react-query"

import { listPermissionProfiles } from "@/api"
import { queryKeys } from "@/api/query-keys"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { useT } from "@/hooks/use-t"
import { SETTINGS_ROW_CLASS } from "./settings-card"
import {
  SettingsSelect,
  SettingsSelectContent,
  SettingsSelectGroup,
  SettingsSelectItem,
  SettingsSelectTrigger,
  SettingsSelectValue,
} from "./settings-select"
import {
  currentUserPrefsKey,
  useCurrentUserChatPrefs,
  useUserChatPrefsStore,
} from "./user-prefs"

type PolicyOption = {
  value: string
  label: string
  description?: string | null
  disabled?: boolean
}

export function AccessPolicyField() {
  const t = useT()
  const id = useId()
  const prefs = useCurrentUserChatPrefs()
  const setPrefs = useUserChatPrefsStore((state) => state.setPrefs)
  const query = useQuery({
    queryKey: queryKeys.permissionProfiles(currentUserPrefsKey()),
    queryFn: ({ signal }) => listPermissionProfiles(signal),
    retry: false,
    staleTime: 0,
  })
  const profiles = query.data ?? []
  const value = String(prefs.access_policy)
  const options: PolicyOption[] = [
    { value: "default", label: t("common.serverDefault") },
  ]
  for (const profile of profiles) {
    options.push({
      value: String(profile.id),
      label: profile.name,
      description: profile.description,
    })
  }
  const selected = options.find((item) => item.value === value)
  const missing = !selected && query.isSuccess
  if (!selected) {
    options.push({
      value,
      label: t("common.accessProfileId", { id: value }),
      disabled: true,
    })
  }

  function change(next: string | null) {
    const policy =
      next === "default"
        ? next
        : profiles.find((profile) => String(profile.id) === next)?.id
    if (policy != null) setPrefs({ access_policy: policy })
  }

  return (
    <Field
      orientation="horizontal"
      className={SETTINGS_ROW_CLASS}
      data-invalid={missing || undefined}
    >
      <FieldContent>
        <FieldLabel htmlFor={id}>{t("common.defaultAccessPolicy")}</FieldLabel>
        {selected?.description && (
          <FieldDescription>{selected.description}</FieldDescription>
        )}
        <FieldDescription id={`${id}-hint`}>
          {t("hints.accessPolicy")}
        </FieldDescription>
        {query.isPending && (
          <FieldDescription>{t("common.loading")}</FieldDescription>
        )}
        {missing && (
          <FieldError>{t("common.accessProfileUnavailable")}</FieldError>
        )}
        {query.isSuccess && !missing && profiles.length === 0 && (
          <FieldDescription>{t("common.noAccessProfiles")}</FieldDescription>
        )}
        {query.isError && (
          <FieldError>
            {t("common.accessProfilesLoadFailed")}
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => void query.refetch()}
            >
              {t("common.retry")}
            </Button>
          </FieldError>
        )}
      </FieldContent>
      <SettingsSelect items={options} value={value} onValueChange={change}>
        <SettingsSelectTrigger
          id={id}
          aria-describedby={`${id}-hint`}
          aria-invalid={missing || undefined}
        >
          <SettingsSelectValue />
        </SettingsSelectTrigger>
        <SettingsSelectContent>
          <SettingsSelectGroup>
            {options.map((item) => (
              <SettingsSelectItem
                key={item.value}
                value={item.value}
                disabled={item.disabled}
              >
                <span className="flex min-w-0 flex-col">
                  <span>{item.label}</span>
                  {item.description && (
                    <span className="text-xs text-muted-foreground">
                      {item.description}
                    </span>
                  )}
                </span>
              </SettingsSelectItem>
            ))}
          </SettingsSelectGroup>
        </SettingsSelectContent>
      </SettingsSelect>
    </Field>
  )
}
