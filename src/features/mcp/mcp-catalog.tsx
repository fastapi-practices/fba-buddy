import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ListTreeIcon } from "lucide-react"
import { apiErrorMessage } from "@/api/http"
import { inspectMcp, readMcpEntry, type McpEntry } from "@/api/mcp-catalog"
import { ResourceSection } from "@/components/resource-view"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useT } from "@/hooks/use-t"
import { useAccountSourceStore } from "@/lib/account-source"

export function McpCatalogPanel({ id }: { id: number }) {
  const t = useT()
  const epoch = useAccountSourceStore((state) => state.epoch)
  const catalog = useQuery({
    queryKey: ["mcp-catalog", epoch, id],
    queryFn: ({ signal }) => inspectMcp(id, signal),
    enabled: false,
    retry: false,
    gcTime: 0,
  })
  const [entry, select] = useState<McpEntry | null>(null)
  const [args, setArgs] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState("")
  const [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  function choose(item: McpEntry | null) {
    controller.current?.abort()
    select(item)
    setPreview("")
    setBusy(false)
    setArgs({})
  }
  async function load(item: McpEntry) {
    const request = new AbortController()
    controller.current = request
    setBusy(true)
    try {
      const text = await readMcpEntry(id, item, args, request.signal)
      if (!request.signal.aborted) setPreview(text)
    } catch (error) {
      if (!request.signal.aborted)
        setPreview(apiErrorMessage(error, t("oauth.checkFailed")))
    } finally {
      if (!request.signal.aborted) setBusy(false)
    }
  }
  return (
    <ResourceSection label={t("common.mcpCatalog")} icon={ListTreeIcon}>
      <div className="flex flex-col gap-3 text-sm">
        <Button
          variant="outline"
          className="w-fit"
          disabled={catalog.isFetching}
          onClick={() => {
            choose(null)
            void catalog.refetch()
          }}
        >
          {catalog.isFetching ? t("common.loading") : t("common.inspectMcp")}
        </Button>
        {catalog.isError ? (
          <p role="alert">
            {apiErrorMessage(catalog.error, t("oauth.checkFailed"))}
          </p>
        ) : catalog.data ? (
          <>
            <span className="text-muted-foreground">
              {t("common.tools")} · {catalog.data.tools.length} ·{" "}
              {catalog.data.elapsed_ms} ms
            </span>
            {catalog.data.tools.map((tool) => (
              <details key={tool.name}>
                <summary className="cursor-pointer break-all">
                  {tool.name} ·{" "}
                  {tool.policy === "deny"
                    ? t("common.deny")
                    : tool.policy === "ask"
                      ? t(id < 0 ? "common.confirm" : "common.mcpAppRequest")
                      : tool.read_only
                        ? t("common.mcpReadOnly")
                        : t("common.mcpMayWrite")}
                </summary>
                <p className="break-words whitespace-pre-wrap text-muted-foreground">
                  {tool.description}
                </p>
              </details>
            ))}
            {[...catalog.data.prompts, ...catalog.data.resources].map(
              (item) => (
                <Button
                  className="w-fit max-w-full justify-start"
                  variant="secondary"
                  key={item.uri ?? item.name}
                  onClick={() => choose(item)}
                >
                  <span className="truncate">
                    {item.uri ? t("common.resources") : t("common.prompt")} ·{" "}
                    {item.name}
                  </span>
                </Button>
              )
            )}
            {entry ? (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  void load(entry)
                }}
              >
                <strong>{entry.name}</strong>
                <p>{entry.description}</p>
                {Object.entries(entry.arguments).map(([name, required]) => (
                  <label key={name}>
                    {name}
                    {required ? " *" : ""}
                    <Input
                      required={required}
                      value={Object.hasOwn(args, name) ? args[name] : ""}
                      onChange={(event) =>
                        setArgs({ ...args, [name]: event.target.value })
                      }
                    />
                  </label>
                ))}
                <Button
                  type="submit"
                  variant="outline"
                  disabled={busy}
                  className="w-fit"
                >
                  {busy ? t("common.loading") : t("common.mcpPreview")}
                </Button>
                {preview ? (
                  <pre className="max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs break-words whitespace-pre-wrap select-text">
                    {preview}
                  </pre>
                ) : null}
              </form>
            ) : null}
          </>
        ) : null}
      </div>
    </ResourceSection>
  )
}
