import { useRef, useState } from "react"
import { DownloadIcon, FileIcon } from "lucide-react"

import { downloadKnowledgeDocumentFile } from "@/api/workspace"
import { apiErrorMessage } from "@/api/http"
import { ResourceSection } from "@/components/resource-view"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { formatAttachmentSize } from "@/features/chat/attachments"
import { useT } from "@/hooks/use-t"
import { dataSourceSignal } from "@/lib/account-source"
import type { WorkspaceKnowledgeItem } from "@/lib/types"

/** 后端保留上传原件：知识详情里给出原件下载，抽取正文之外的原始版式不会丢 */
export function KnowledgeSourceFile({
  item,
}: {
  item: WorkspaceKnowledgeItem
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const pending = useRef<AbortController | null>(null)

  if (!item.source_object_key && item.source_storage_id == null) {
    return null
  }

  const meta = [
    item.source_mime_type,
    item.source_size != null ? formatAttachmentSize(item.source_size) : null,
  ]
    .filter(Boolean)
    .join(" · ")

  async function download() {
    if (busy) return
    const controller = new AbortController()
    pending.current = controller
    const signal = dataSourceSignal(controller.signal)
    setBusy(true)
    setError("")
    try {
      const blob = await downloadKnowledgeDocumentFile(
        item.knowledge_base_id,
        item.id,
        signal
      )
      signal.throwIfAborted()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = sourceFileName(item)
      document.body.appendChild(anchor)
      try {
        anchor.click()
      } finally {
        anchor.remove()
        setTimeout(() => URL.revokeObjectURL(url), 40_000)
      }
    } catch (cause) {
      if (!signal.aborted)
        setError(apiErrorMessage(cause, t("common.downloadFailed")))
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <ResourceSection icon={FileIcon} label={t("common.sourceFile")}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate text-sm font-medium">{sourceFileName(item)}</p>
          <p className="truncate text-xs text-muted-foreground">
            {meta || t("common.noDescription")}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void download()}
        >
          {busy ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <DownloadIcon data-icon="inline-start" />
          )}
          {t("common.download")}
        </Button>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </ResourceSection>
  )
}

/** 标题里已带扩展名就原样用，否则按文档类型补一个 */
function sourceFileName(item: WorkspaceKnowledgeItem) {
  const title = item.title.trim() || `knowledge-${item.id}`
  const extension =
    item.file_type === "image"
      ? (item.source_mime_type?.split("/")[1]?.split(";")[0] ?? "png")
      : item.file_type
  return title.toLowerCase().endsWith(`.${extension.toLowerCase()}`)
    ? title
    : `${title}.${extension}`
}
