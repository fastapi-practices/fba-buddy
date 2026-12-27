import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { EllipsisIcon, RefreshCwIcon } from "lucide-react"
import { useState } from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Field,
  FieldContent,
  FieldLabel,
  FieldDescription,
} from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { useT } from "@/hooks/use-t"
import {
  isBundledRuntime,
  runtimeGroups,
  runtimeNames,
  type RuntimeRequest,
  type RuntimeItem,
} from "@/shared/runtimes"
import type { BuddyDesktopApi } from "@/shared/desktop"
import {
  SettingsBlock,
  SettingsCard,
  SettingsPageHeader,
  SETTINGS_ROW_CLASS,
} from "./settings-card"

const queryKey = ["desktop", "runtime-tools"] as const

export function RuntimeSettings({
  tools,
}: {
  tools: NonNullable<BuddyDesktopApi["runtimeTools"]>
}) {
  const t = useT()
  const client = useQueryClient()
  const [removing, setRemoving] = useState<RuntimeItem | null>(null)
  const list = useQuery({
    queryKey,
    queryFn: () => tools({ action: "list" }),
    retry: false,
    staleTime: 0,
  })
  const action = useMutation({
    mutationFn: (request: RuntimeRequest) => tools(request),
    onSuccess: (items) => client.setQueryData(queryKey, items),
    onError: () => {
      void client.invalidateQueries({ queryKey })
      toast.add({ title: t("runtimes.failed"), type: "error" })
    },
  })
  const pending =
    action.isPending && action.variables.action !== "list"
      ? action.variables.id
      : null
  function name(item: RuntimeItem) {
    return item.id === "pythonOffice" || item.id === "nodeOffice"
      ? t(`runtimes.${item.id}`)
      : runtimeNames[item.id]
  }
  function row(item: RuntimeItem) {
    const { id, source, installed, version } = item
    const bundled = isBundledRuntime(id)
    const managed = source === "managed" || (source === "broken" && !bundled)
    const update = !!installed && installed !== version
    const installing = source === "missing" || source === "system" || update
    const reveal =
      source === "managed" || source === "system" || source === "bundled"
    const busy = pending === id
    return (
      <Field key={id} orientation="horizontal" className={SETTINGS_ROW_CLASS}>
        <FieldContent>
          <FieldLabel>
            {name(item)}
            {source !== "system" && source !== "unsupported" && (
              <span className="font-normal text-muted-foreground tabular-nums">
                {installed ?? version}
              </span>
            )}
          </FieldLabel>
          <FieldDescription>{t(`runtimes.about.${id}`)}</FieldDescription>
        </FieldContent>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-sm text-muted-foreground" role="status">
            {busy ? t("runtimes.working") : t(`runtimes.${source}`)}
          </span>
          {busy ? (
            <Spinner />
          ) : (
            <>
              {installing && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={action.isPending}
                  onClick={() => action.mutate({ id, action: "install" })}
                >
                  {update
                    ? t("runtimes.update", { version })
                    : source === "system"
                      ? t("runtimes.managedInstall")
                      : t("runtimes.install")}
                </Button>
              )}
              {(reveal || managed) && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={action.isPending}
                        aria-label={name(item) + " · " + t("common.more")}
                      />
                    }
                  >
                    <EllipsisIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuGroup>
                      {reveal && (
                        <DropdownMenuItem
                          onClick={() =>
                            action.mutate({ id, action: "reveal" })
                          }
                        >
                          {t("runtimes.reveal")}
                        </DropdownMenuItem>
                      )}
                      {managed && !update && (
                        <DropdownMenuItem
                          onClick={() =>
                            action.mutate({ id, action: "install" })
                          }
                        >
                          {t("runtimes.repair")}
                        </DropdownMenuItem>
                      )}
                      {managed && (
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={!!item.requiredBy}
                          onClick={() => setRemoving(item)}
                        >
                          {item.requiredBy
                            ? t("runtimes.required", {
                                name: t(`runtimes.${item.requiredBy}`),
                              })
                            : t("runtimes.remove")}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>
          )}
        </div>
      </Field>
    )
  }
  return (
    <div className="flex flex-1 flex-col gap-8">
      <SettingsPageHeader
        title={t("runtimes.title")}
        action={
          <Button
            variant="outline"
            disabled={list.isFetching || action.isPending}
            onClick={() => void list.refetch()}
          >
            {list.isFetching ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RefreshCwIcon data-icon="inline-start" />
            )}
            {t("runtimes.check")}
          </Button>
        }
      />
      {list.isError && <p role="alert">{t("runtimes.failed")}</p>}
      {list.data &&
        (["core", "commands", "office"] as const).map((group) => (
          <SettingsBlock key={group} title={t(`runtimes.${group}`)}>
            <SettingsCard>
              {runtimeGroups[group].map((id) => {
                const item = list.data.find((entry) => entry.id === id)
                return item ? row(item) : null
              })}
            </SettingsCard>
          </SettingsBlock>
        ))}
      <AlertDialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("runtimes.removeTitle", {
                name: removing ? name(removing) : "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("runtimes.removeHint")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (removing)
                  action.mutate({ id: removing.id, action: "remove" })
              }}
            >
              {t("runtimes.remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
