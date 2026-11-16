import { translateCurrent } from "@/lib/i18n"
import { useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { BotIcon, PencilIcon, SparklesIcon, Wand2Icon } from "lucide-react"

import {
  ResourceCard,
  ResourceDetailDialog,
  ResourceStarters,
} from "@/components/resource-view"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { applyExpert, listAssistantCategories, listExperts } from "@/api"
import { queryKeys } from "@/api/query-keys"
import { useAppLocation } from "@/app/use-app-location"
import { AssistantEditorDialog } from "@/features/assistants/assistant-editor"
import { ExpertEditorDialog } from "@/features/assistants/expert-editor"
import { ExpertAvatar } from "@/features/assistants/expert-avatar"
import { ExpertDialog } from "@/features/assistants/expert-dialog"
import {
  composerPatchFromExpert,
  filterExperts,
} from "@/features/assistants/expert-apply"
import { useComposerStore } from "@/features/chat/composer-store"
import {
  ALL_ASSISTANT_CATEGORY,
  ASSISTANT_SORT_OPTIONS,
  assistantInitial,
  assistantOpening,
  assistantOpenings,
  filterAssistants,
  formatUsageCount,
} from "@/features/assistants/assistant"
import {
  startAssistantChat,
  useAssistantSearchStore,
  useAssistants,
} from "@/features/assistants/assistant-state"
import { usePrefsStore } from "@/features/shell/prefs-store"
import { SIDEBAR_EDGE_INSET_X_CLASS } from "@/features/shell/sidebar-style"
import { avatarFallbackTone } from "@/lib/avatar-tone"
import { useT } from "@/hooks/use-t"
import { apiErrorMessage } from "@/api/http"
import { notifyError } from "@/lib/notify"
import { canEditOwnedResource } from "@/lib/ownership"
import { cn } from "@/lib/utils"
import type {
  AssistantItem,
  AssistantSortType,
  ExpertDetail,
  ExpertItem,
} from "@/lib/types"

export function AssistantsPage() {
  const t = useT()
  const queryClient = useQueryClient()
  const section = useAppLocation().assistantsSection
  const query = useAssistantSearchStore((state) => state.query)
  const createKind = useAssistantSearchStore((state) => state.createKind)
  const closeCreate = useAssistantSearchStore((state) => state.closeCreate)
  const [category, setCategory] = useState(ALL_ASSISTANT_CATEGORY)
  const [sortType, setSortType] = useState<AssistantSortType>("comprehensive")
  const [selected, setSelected] = useState<AssistantItem | null>(null)
  const [selectedExpert, setSelectedExpert] = useState<ExpertItem | null>(null)
  const [editor, setEditor] = useState<AssistantItem | "create" | null>(null)
  const [expertEditor, setExpertEditor] = useState<
    ExpertDetail | "create" | null
  >(null)
  const [applyingExpertId, setApplyingExpertId] = useState<number | null>(null)
  const assistantsQuery = useAssistants(sortType)
  const expertsQuery = useQuery({
    queryKey: queryKeys.experts(),
    queryFn: listExperts,
  })

  useEffect(() => {
    return () => {
      useAssistantSearchStore.getState().setQuery("")
      useAssistantSearchStore.getState().closeCreate()
    }
  }, [])

  const categoriesQuery = useQuery({
    queryKey: queryKeys.assistantCategories(),
    queryFn: listAssistantCategories,
  })

  const assistants = useMemo(
    () => assistantsQuery.data ?? [],
    [assistantsQuery.data]
  )
  const experts = useMemo(() => expertsQuery.data ?? [], [expertsQuery.data])
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data]
  )
  const filtered = useMemo(
    () => filterAssistants(assistants, query, category),
    [assistants, category, query]
  )
  const filteredExperts = useMemo(
    () => filterExperts(experts, query),
    [experts, query]
  )
  const hasUncategorized = assistants.some(
    (item) => !(item.category ?? "").trim()
  )
  const categoryChips = useMemo(() => {
    const chips = [
      { code: ALL_ASSISTANT_CATEGORY, name: t("common.all") },
      ...[...categories].sort((left, right) => left.sort - right.sort),
    ]
    if (hasUncategorized) {
      chips.push({ code: "", name: t("common.uncategorized") })
    }
    return chips
  }, [categories, hasUncategorized, t])

  function startChat(assistant: AssistantItem, opening?: string) {
    startAssistantChat(assistant.id, opening || assistantOpening(assistant))
    setSelected(null)
  }

  async function applyExpertTemplate(expert: ExpertDetail, opening?: string) {
    if (applyingExpertId != null) {
      return
    }
    setApplyingExpertId(expert.id)
    try {
      const result = await applyExpert(expert.id)
      const patch = composerPatchFromExpert(result)
      if (patch.assistantId == null) {
        throw new Error(t("common.couldNotCreateTheAssistant"))
      }
      useComposerStore.getState().setMcpIds(patch.mcpIds)
      void queryClient.invalidateQueries({
        queryKey: queryKeys.assistantLists(),
      })
      setSelectedExpert(null)
      startAssistantChat(patch.assistantId, opening || patch.opening)
    } catch (error) {
      notifyError(
        apiErrorMessage(error, t("common.couldNotApplyTheExpertTemplate"))
      )
    } finally {
      setApplyingExpertId(null)
    }
  }

  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div
        className={cn(
          "flex min-h-full w-full flex-col gap-6 py-6",
          SIDEBAR_EDGE_INSET_X_CLASS
        )}
      >
        {section === "expert" ? (
          <ExpertsPane
            loading={expertsQuery.isLoading}
            error={expertsQuery.isError}
            errorMessage={apiErrorMessage(
              expertsQuery.error,
              translateCurrent("common.pleaseTryAgainLater")
            )}
            experts={experts}
            filtered={filteredExperts}
            onOpen={(expert) => setSelectedExpert(expert)}
          />
        ) : assistantsQuery.isLoading ? (
          <AssistantsGridSkeleton />
        ) : assistantsQuery.isError ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BotIcon />
              </EmptyMedia>
              <EmptyTitle>
                {t("common.couldNotLoadName", { name: t("common.assistant") })}
              </EmptyTitle>
              <EmptyDescription>
                {apiErrorMessage(
                  assistantsQuery.error,
                  translateCurrent("common.pleaseTryAgainLater")
                )}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {categoryChips.map((chip) => {
                  const selectedChip = category === chip.code
                  return (
                    <Button
                      key={chip.code || "uncategorized"}
                      type="button"
                      size="sm"
                      variant={selectedChip ? "secondary" : "outline"}
                      aria-pressed={selectedChip}
                      onClick={() => setCategory(chip.code)}
                    >
                      {chip.name}
                    </Button>
                  )
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Tabs
                  value={sortType}
                  onValueChange={(value) => {
                    if (
                      value === "comprehensive" ||
                      value === "hottest" ||
                      value === "newest"
                    ) {
                      setSortType(value)
                    }
                  }}
                >
                  <TabsList>
                    {ASSISTANT_SORT_OPTIONS.map((option) => (
                      <TabsTrigger key={option.value} value={option.value}>
                        {t(option.label)}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>
            </div>

            {filtered.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <BotIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {assistants.length === 0
                      ? t("common.noAssistants")
                      : t("common.noMatchingAssistants")}
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((item) => (
                  <AssistantCard
                    key={item.id}
                    assistant={item}
                    onOpen={() => setSelected(item)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <AssistantDialog
        assistant={selected}
        onClose={() => setSelected(null)}
        onStart={startChat}
        onEdit={(item) => {
          setSelected(null)
          setEditor(item)
        }}
      />
      {selectedExpert ? (
        <ExpertDialog
          key={selectedExpert.id}
          expert={selectedExpert}
          applying={
            selectedExpert != null && applyingExpertId === selectedExpert.id
          }
          onClose={() => setSelectedExpert(null)}
          onApply={(item, opening) => void applyExpertTemplate(item, opening)}
          onEdit={(item) => {
            setSelectedExpert(null)
            setExpertEditor(item)
          }}
        />
      ) : null}
      <AssistantEditorDialog
        open={editor != null || createKind === "assistant"}
        assistant={
          createKind === "assistant" || editor === "create" ? null : editor
        }
        categories={categories}
        onOpenChange={(open) => {
          if (!open) {
            setEditor(null)
            closeCreate()
          }
        }}
      />
      <ExpertEditorDialog
        open={expertEditor != null || createKind === "expert"}
        expert={
          createKind === "expert" || expertEditor === "create"
            ? null
            : expertEditor
        }
        onOpenChange={(open) => {
          if (!open) {
            setExpertEditor(null)
            closeCreate()
          }
        }}
      />
    </div>
  )
}

function AssistantsGridSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-7 w-16 rounded-md" />
        <Skeleton className="h-7 w-20 rounded-md" />
        <Skeleton className="h-7 w-24 rounded-md" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  )
}

function ExpertsPane({
  loading,
  error,
  errorMessage,
  experts,
  filtered,
  onOpen,
}: {
  loading: boolean
  error: boolean
  errorMessage: string
  experts: ExpertItem[]
  filtered: ExpertItem[]
  onOpen: (expert: ExpertItem) => void
}) {
  const t = useT()

  if (loading) {
    return <AssistantsGridSkeleton />
  }
  if (error) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SparklesIcon />
          </EmptyMedia>
          <EmptyTitle>
            {t("common.couldNotLoadName", { name: t("common.experts") })}
          </EmptyTitle>
          <EmptyDescription>{errorMessage}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  if (filtered.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SparklesIcon />
          </EmptyMedia>
          <EmptyTitle>
            {experts.length === 0
              ? t("common.noExperts")
              : t("common.noMatchingExperts")}
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {filtered.map((expert) => (
        <ExpertCard
          key={expert.id}
          expert={expert}
          onOpen={() => onOpen(expert)}
        />
      ))}
    </div>
  )
}

function AssistantDialog({
  assistant,
  onClose,
  onStart,
  onEdit,
}: {
  assistant: AssistantItem | null
  onClose: () => void
  onStart: (assistant: AssistantItem, opening?: string) => void
  onEdit: (assistant: AssistantItem) => void
}) {
  const t = useT()
  const locale = usePrefsStore((state) => state.locale)

  return (
    <ResourceDetailDialog
      detail={
        assistant
          ? {
              avatar: (
                <AssistantAvatar
                  assistant={assistant}
                  className="size-16 shrink-0"
                />
              ),
              title: assistant.name,
              meta: formatUsageCount(assistant.usage_count, locale),
              actions: (
                <>
                  <Button
                    type="button"
                    size="lg"
                    className="w-fit"
                    onClick={() => onStart(assistant)}
                  >
                    <Wand2Icon data-icon="inline-start" />
                    {t("common.summonAssistant")}
                  </Button>
                  {canEditOwnedResource(assistant.user_id) ? (
                    <Button
                      type="button"
                      size="lg"
                      variant="outline"
                      className="w-fit"
                      onClick={() => onEdit(assistant)}
                    >
                      <PencilIcon data-icon="inline-start" />
                      {t("common.edit")}
                    </Button>
                  ) : null}
                </>
              ),
              description: assistant.description ?? "",
            }
          : null
      }
      onClose={onClose}
    >
      {assistant ? (
        <ResourceStarters
          label={t("common.letTheAssistantHelp")}
          openings={assistantOpenings(assistant)}
          onPick={(opening) => onStart(assistant, opening)}
        />
      ) : null}
    </ResourceDetailDialog>
  )
}

function AssistantCard({
  assistant,
  onOpen,
}: {
  assistant: AssistantItem
  onOpen: () => void
}) {
  const t = useT()
  return (
    <ResourceCard
      avatar={<AssistantAvatar assistant={assistant} className="size-8" />}
      title={assistant.name}
      badges={
        canEditOwnedResource(assistant.user_id) ? null : (
          <Badge variant="outline">{t("common.builtIn")}</Badge>
        )
      }
      description={assistant.description}
      onOpen={onOpen}
    />
  )
}

function AssistantAvatar({
  assistant,
  className,
}: {
  assistant: AssistantItem
  className?: string
}) {
  return (
    <Avatar className={className}>
      <AvatarFallback className={avatarFallbackTone(assistant.id)}>
        {assistantInitial(assistant)}
      </AvatarFallback>
    </Avatar>
  )
}

function ExpertCard({
  expert,
  onOpen,
}: {
  expert: ExpertItem
  onOpen: () => void
}) {
  const t = useT()
  return (
    <ResourceCard
      avatar={<ExpertAvatar expert={expert} className="size-8" />}
      title={expert.name}
      badges={
        canEditOwnedResource(expert.user_id) ? null : (
          <Badge variant="outline">{t("common.builtIn")}</Badge>
        )
      }
      description={expert.description}
      onOpen={onOpen}
    />
  )
}
