import { useQuery } from "@tanstack/react-query"
import {
  BookOpenIcon,
  FileTextIcon,
  PencilIcon,
  PlugIcon,
  RotateCcwIcon,
  SparklesIcon,
  Wand2Icon,
} from "lucide-react"

import { getExpert } from "@/api"
import { apiErrorMessage } from "@/api/http"
import { queryKeys } from "@/api/query-keys"
import {
  ResourceDetailDialog,
  ResourcePanel,
  ResourceSection,
  ResourceStarters,
} from "@/components/resource-view"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { formatUsageCount } from "@/features/assistants/assistant"
import { expertOpenings } from "@/features/assistants/expert-apply"
import { ExpertAvatar } from "@/features/assistants/expert-avatar"
import { usePrefsStore } from "@/features/shell/prefs-store"
import { ExpandableText } from "@/features/workspace/expandable-text"
import { useT } from "@/hooks/use-t"
import { canEditOwnedResource } from "@/lib/ownership"
import type { ExpertDetail, ExpertItem } from "@/lib/types"

export function ExpertDialog({
  expert,
  applying,
  onClose,
  onApply,
  onEdit,
}: {
  expert: ExpertItem
  applying: boolean
  onClose: () => void
  onApply: (expert: ExpertDetail, opening?: string) => void
  onEdit: (expert: ExpertDetail) => void
}) {
  const t = useT()
  const locale = usePrefsStore((state) => state.locale)
  const detailQuery = useQuery({
    queryKey: queryKeys.expert(expert.id),
    queryFn: ({ signal }) => getExpert(expert.id, signal),
    refetchOnMount: "always",
    retry: false,
  })
  const loading = detailQuery.isFetching || detailQuery.isPending
  const detail = !loading && !detailQuery.isError ? detailQuery.data : undefined
  const summary = detail ?? expert

  return (
    <ResourceDetailDialog
      detail={{
        avatar: <ExpertAvatar expert={summary} className="size-16 shrink-0" />,
        title: summary.name,
        meta: formatUsageCount(summary.usage_count, locale),
        actions: (
          <>
            <Button
              type="button"
              size="lg"
              className="w-fit"
              disabled={!detail || applying}
              onClick={() => {
                if (detail) onApply(detail)
              }}
            >
              {applying ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Wand2Icon data-icon="inline-start" />
              )}
              {applying ? t("common.applying") : t("common.summonExpert")}
            </Button>
            {canEditOwnedResource(summary.user_id) ? (
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="w-fit"
                disabled={!detail || applying}
                onClick={() => {
                  if (detail) onEdit(detail)
                }}
              >
                <PencilIcon data-icon="inline-start" />
                {t("common.edit")}
              </Button>
            ) : null}
          </>
        ),
        description: summary.description ?? "",
      }}
      onClose={onClose}
    >
      {loading ? (
        <div role="status" className="flex flex-col gap-5">
          <span className="sr-only">{t("common.loading")}</span>
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      ) : detailQuery.isError ? (
        <Empty role="alert">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SparklesIcon />
            </EmptyMedia>
            <EmptyTitle>{t("expert.detailLoadFailed")}</EmptyTitle>
            <EmptyDescription>
              {apiErrorMessage(
                detailQuery.error,
                t("common.pleaseTryAgainLater")
              )}
            </EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" onClick={() => void detailQuery.refetch()}>
            <RotateCcwIcon data-icon="inline-start" />
            {t("common.retry")}
          </Button>
        </Empty>
      ) : detail ? (
        <>
          <ResourceStarters
            label={t("common.letTheExpertHelp")}
            openings={expertOpenings(detail)}
            disabled={applying}
            onPick={(opening) => onApply(detail, opening)}
          />
          <ExpertBindings expert={detail} />
          <ResourceSection icon={FileTextIcon} label={t("fields.prompt")}>
            <ResourcePanel>
              <ExpandableText
                text={detail.prompt}
                emptyLabel={t("common.noPrompt")}
              />
            </ResourcePanel>
          </ResourceSection>
        </>
      ) : null}
    </ResourceDetailDialog>
  )
}

function ExpertBindings({ expert }: { expert: ExpertDetail }) {
  const t = useT()
  const groups: Array<{
    key: string
    icon: typeof PlugIcon
    label: string
    items: Array<{
      id: number
      name: string
      description: string | null
      version?: string
    }>
  }> = [
    { key: "mcp", icon: PlugIcon, label: t("common.mcp"), items: expert.mcps },
    {
      key: "skill",
      icon: SparklesIcon,
      label: t("common.skills"),
      items: expert.skills,
    },
    {
      key: "knowledge",
      icon: BookOpenIcon,
      label: t("knowledge.title"),
      items: expert.knowledge_bases,
    },
  ].filter((group) => group.items.length > 0)

  if (groups.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">{t("expert.noBindings")}</p>
    )
  }

  return (
    <>
      {groups.map(({ key, icon, label, items }) => (
        <ResourceSection
          key={key}
          icon={icon}
          label={label}
          badge={<Badge variant="secondary">{items.length}</Badge>}
        >
          <ul className="flex flex-col divide-y rounded-xl border">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex min-w-0 flex-col gap-1.5 p-3 wrap-anywhere"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-medium">{item.name}</p>
                  {item.version?.trim() ? (
                    <Badge variant="outline">v{item.version}</Badge>
                  ) : null}
                </div>
                <ExpandableText
                  text={item.description ?? ""}
                  emptyLabel={t("common.noDescription")}
                />
              </li>
            ))}
          </ul>
        </ResourceSection>
      ))}
    </>
  )
}
