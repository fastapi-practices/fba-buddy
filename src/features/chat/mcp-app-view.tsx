import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { mcpAppRequest } from "@/api/mcp-catalog"
import { Button } from "@/components/ui/button"
import { useConversationId } from "@/features/chat/conversation-context"
import {
  createMcpAppHost,
  mcpAppDocument,
  mcpAppReference,
  type McpAppReference,
} from "@/features/chat/mcp-app"
import { useT } from "@/hooks/use-t"
import { useAccountSourceStore } from "@/lib/account-source"

type AppResource = { html: string; metadata: unknown; server_name: string }
type Pending = { label: string; settle: (approved: boolean) => void }

export function McpAppView({ value }: { value: Record<string, unknown> }) {
  const conversation = useConversationId()
  const epoch = useAccountSourceStore((state) => state.epoch)
  const source = mcpAppReference(value.content)
  if (!conversation || !source) return null
  return (
    <McpAppFrame
      key={JSON.stringify([epoch, conversation, value.id, source])}
      conversation={conversation}
      source={source}
      value={value}
    />
  )
}

function McpAppFrame({
  conversation,
  source,
  value,
}: {
  conversation: string
  source: McpAppReference
  value: Record<string, unknown>
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [height, setHeight] = useState(320)
  const [expanded, setExpanded] = useState(false)
  const [request, setRequest] = useState<Pending | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const epoch = useAccountSourceStore((state) => state.epoch)
  const { mcpId, toolName, resourceUri } = source
  const { data, isError, refetch } = useQuery({
    queryKey: [
      "mcp-app",
      epoch,
      conversation,
      value.id,
      mcpId,
      toolName,
      resourceUri,
    ],
    queryFn: ({ signal }) =>
      mcpAppRequest<AppResource>(conversation, source, "resource", signal),
    enabled: open,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  })
  const toolInput = value.toolInput
  const result = value.result
  useEffect(() => {
    const iframe = frame.current
    if (!data || !open || !iframe) return
    const ref = { mcpId, toolName, resourceUri }
    let pending = false
    const host = createMcpAppHost({
      post: (message) => iframe.contentWindow?.postMessage(message, "*"),
      context: () => ({
        displayMode: "inline",
        theme: document.documentElement.classList.contains("dark")
          ? "dark"
          : "light",
      }),
      displayMode: async (mode) => {
        setExpanded(mode === "fullscreen")
        return mode
      },
      sizeChanged: setHeight,
      initialized: () => {
        host.notify("ui/notifications/tool-input", {
          arguments: toolInput ?? {},
        })
        host.notify("ui/notifications/tool-result", result)
      },
      callTool: async (name, args, signal) => {
        const tool = { name, arguments: args }
        const info = await mcpAppRequest<{ name: string; read_only: boolean }>(
          conversation,
          ref,
          "tool-info",
          signal,
          tool
        )
        signal.throwIfAborted()
        let approval_token: string | undefined
        if (!info.read_only) {
          if (pending) throw new Error("Approval pending")
          pending = true
          const approved = await new Promise<boolean>((resolve) => {
            function cancel() {
              resolve(false)
            }
            signal.addEventListener("abort", cancel, { once: true })
            setRequest({
              label: JSON.stringify(tool, null, 2),
              settle: (ok) => {
                signal.removeEventListener("abort", cancel)
                resolve(ok)
              },
            })
          })
          pending = false
          setRequest(null)
          if (!approved || signal.aborted) throw new Error("Declined")
          const ticket = await mcpAppRequest<{ approval_token: string }>(
            conversation,
            ref,
            "approve-tool",
            signal,
            tool
          )
          approval_token = ticket.approval_token
        }
        signal.throwIfAborted()
        return mcpAppRequest(conversation, ref, "call-tool", signal, {
          ...tool,
          approval_token,
        })
      },
    })
    function receive(event: MessageEvent) {
      if (event.source !== iframe?.contentWindow || event.origin !== "null")
        return
      void host.receive(event.data)
    }
    window.addEventListener("message", receive)
    iframe.srcdoc = mcpAppDocument(data.html, data.metadata)
    return () => {
      window.removeEventListener("message", receive)
      host.dispose()
    }
  }, [
    open,
    data,
    conversation,
    mcpId,
    toolName,
    resourceUri,
    toolInput,
    result,
  ])
  return (
    <section
      className={
        expanded
          ? "fixed inset-0 z-50 overflow-auto bg-background p-4"
          : "my-2 min-w-0 rounded-lg border p-2"
      }
    >
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setExpanded(false)
          setOpen(!open)
        }}
      >
        {open ? t("common.close") : t("common.mcpApp")} ·{" "}
        {data?.server_name ?? toolName}
      </Button>
      {open ? (
        isError ? (
          <Button variant="ghost" onClick={() => void refetch()}>
            {t("common.mcpAppUnavailable")}
          </Button>
        ) : data ? (
          <>
            {request ? (
              <div
                role="alert"
                className="my-2 flex flex-col gap-2 rounded-md border p-3"
              >
                <strong>
                  {t("common.mcpAppRequest")} · {data.server_name}
                </strong>
                <pre className="max-h-60 overflow-auto text-xs whitespace-pre-wrap">
                  {request.label}
                </pre>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => request.settle(false)}
                  >
                    {t("common.deny")}
                  </Button>
                  <Button size="sm" onClick={() => request.settle(true)}>
                    {t("common.confirm")}
                  </Button>
                </div>
              </div>
            ) : null}
            <iframe
              ref={frame}
              title={data.server_name}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              className="mt-2 w-full border-0"
              style={{ height: expanded ? "85vh" : height }}
            />
          </>
        ) : (
          <span>{t("common.mcpAppLoading")}</span>
        )
      ) : null}
    </section>
  )
}
