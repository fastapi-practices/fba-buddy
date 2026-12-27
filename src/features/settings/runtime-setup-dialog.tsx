import { useQueryClient } from "@tanstack/react-query"
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  GitBranchIcon,
  HardDriveIcon,
  PackageIcon,
  PresentationIcon,
  SearchIcon,
  TerminalIcon,
} from "lucide-react"
import { useEffect, useEffectEvent, useState } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { useT } from "@/hooks/use-t"
import {
  isBundledRuntime,
  runtimeNames,
  type RuntimeItem,
} from "@/shared/runtimes"
import type { RuntimeSetup, RuntimeSetupEvent } from "@/shared/runtime-setup"

const icons = {
  python: TerminalIcon,
  node: TerminalIcon,
  pythonOffice: FileSpreadsheetIcon,
  nodeOffice: PresentationIcon,
  git: GitBranchIcon,
  docx: FileTextIcon,
  uv: PackageIcon,
  bgrep: SearchIcon,
  rg: SearchIcon,
}

export function RuntimeSetupDialog() {
  const t = useT()
  const client = useQueryClient()
  const [queue, setQueue] = useState<RuntimeSetup[]>([])
  const request = queue[0]
  const desktop = window.buddyDesktop
  const update = useEffectEvent((event: RuntimeSetupEvent) => {
    if ("done" in event) {
      setQueue((current) =>
        current.filter((item) => item.token !== event.token)
      )
      void client.invalidateQueries({ queryKey: ["desktop", "runtime-tools"] })
      if (event.done === "ready")
        toast.add({ type: "success", title: t("setup.ready") })
      if (event.done === "expired")
        toast.add({ type: "info", title: t("setup.expired") })
      return
    }
    setQueue((current) =>
      current.some((item) => item.token === event.token)
        ? current.map((item) => (item.token === event.token ? event : item))
        : [...current, event]
    )
  })
  useEffect(() => {
    if (!desktop?.onRuntimeSetup || !desktop.answerRuntimeSetup) return
    const active = new Set<string>()
    const unsubscribe = desktop.onRuntimeSetup((event) => {
      if ("done" in event) active.delete(event.token)
      else active.add(event.token)
      update(event)
    })
    return () => {
      unsubscribe()
      for (const token of active)
        void desktop.answerRuntimeSetup?.(token, "cancel").catch(() => {})
    }
  }, [desktop])

  if (!request) return null
  const { token, items, index, step, problem, context } = request
  const unavailable = items.some((item) => item.source === "unsupported")
  const blocked = unavailable || items.some((item) => isBundledRuntime(item.id))
  const recovery = context === "recovery"
  const answer = (action: "install" | "cancel") => {
    void desktop?.answerRuntimeSetup?.(token, action).catch(() => {
      setQueue((current) => current.filter((item) => item.token !== token))
      toast.add({ type: "error", title: t("setup.disconnected") })
    })
  }
  function name({ id }: RuntimeItem) {
    return id === "pythonOffice" || id === "nodeOffice"
      ? t(`runtimes.${id}`)
      : runtimeNames[id]
  }
  const title = blocked
    ? t("setup.unavailable")
    : problem
      ? t("setup.error", { name: name(items[index]) })
      : step
        ? t("setup.busy")
        : t("setup.title")
  const description = blocked
    ? t(unavailable ? "setup.platform" : "setup.bundled")
    : context === "mcp"
      ? t("setup.mcp", { name: request.server ?? "" })
      : recovery
        ? t("setup.recovery")
        : t("setup.sandbox")
  return (
    <Dialog
      key={token}
      open
      onOpenChange={(open) => {
        if (!open && !step) answer("cancel")
      }}
    >
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {description}
          </DialogDescription>
        </DialogHeader>
        <ItemGroup className="max-h-[42dvh] overflow-y-auto">
          {items.map((item, i) => {
            const { id, version, source } = item
            const Icon = icons[id]
            const complete = i < index
            const active = i === index
            return (
              <Item key={id} role="listitem" variant="muted" size="sm">
                <ItemMedia variant="icon">
                  <Icon />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>
                    {name(item)}
                    <span className="font-normal text-muted-foreground tabular-nums">
                      {version}
                    </span>
                  </ItemTitle>
                  <ItemDescription>{t(`runtimes.about.${id}`)}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  {complete ? (
                    <CheckCircle2Icon
                      className="size-4"
                      aria-label={t("runtimes.managed")}
                    />
                  ) : active && step ? (
                    <Spinner />
                  ) : active && problem ? (
                    <CircleAlertIcon className="size-4" />
                  ) : source === "broken" ||
                    source === "system" ||
                    item.installed ? (
                    <Badge variant="outline">
                      {t(
                        source === "system"
                          ? "setup.independent"
                          : item.installed
                            ? "setup.update"
                            : "setup.repair"
                      )}
                    </Badge>
                  ) : null}
                </ItemActions>
              </Item>
            )
          })}
        </ItemGroup>
        {problem ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{t(`setup.problem.${problem}`)}</AlertTitle>
            <AlertDescription>{t("setup.retryHint")}</AlertDescription>
          </Alert>
        ) : (
          !blocked && (
            <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
              <HardDriveIcon className="mt-0.5 size-3.5 shrink-0" />
              {t(
                step
                  ? "setup.background"
                  : items.some((item) => item.source === "system")
                    ? "setup.separate"
                    : "setup.location"
              )}
            </p>
          )
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => answer("cancel")}>
            {t(
              blocked
                ? "common.close"
                : step
                  ? "setup.stopWaiting"
                  : "setup.later"
            )}
          </Button>
          {!blocked && (
            <Button disabled={!!step} onClick={() => answer("install")}>
              {step ? (
                <>
                  <Spinner data-icon="inline-start" />
                  <span role="status" aria-live="polite">
                    {t(`setup.step.${step}`)}
                    {items.length > 1 && ` · ${index + 1}/${items.length}`}
                  </span>
                </>
              ) : (
                <>
                  <DownloadIcon data-icon="inline-start" />
                  {t(
                    problem
                      ? "common.retry"
                      : recovery
                        ? "runtimes.install"
                        : "setup.continue"
                  )}
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
