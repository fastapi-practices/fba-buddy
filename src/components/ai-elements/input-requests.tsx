import {
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type FormEvent,
} from "react"
import {
  useChatMessage,
  useChatRuntimeState,
} from "@/features/chat/chat-runtime"
import { CircleHelpIcon, XIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { missingDependency } from "@/shared/runtime-setup"
import { Button } from "@/components/ui/button"
import { TooltipIconButton } from "./tooltip-icon-button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire"
import { useT } from "@/hooks/use-t"
import { useConversationId } from "@/features/chat/conversation-context"
import {
  collectInputRequests,
  mergeInputRequestLists,
  messageInputRequests,
  pendingInputRequests as pendingInputRequestList,
} from "@/features/chat/input-requests"
import { inputQuestionComplete, type InputQuestion } from "@/shared/chat-input"
import { currentAccountSource, dataSourceKey } from "@/lib/account-source"
import type { SandboxStatus } from "@/shared/desktop"
import { useLocalMcpLabel } from "@/features/mcp/local-mcp"
import {
  answerInputRequest,
  pendingInputRequests,
  type InputRequest,
} from "@/api/chat-interactions"
import { useConversationAuxiliary } from "@/features/chat/conversation-auxiliary-context"
import { TurnContentContext } from "./transcript"

const defaultSandbox: SandboxStatus = {
  approved: false,
  network: false,
  tools: false,
  heavy: false,
}

function InputRequestPanel({
  request,
  conversationId,
  onResolved,
}: {
  request: InputRequest
  conversationId: string
  onResolved?: (status: "answered" | "cancelled") => void
}) {
  const t = useT()
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({})
  const desktop = window.buddyDesktop
  const localLabel = useLocalMcpLabel(request.mcp_tool)
  const [ownerKey] = useState(dataSourceKey)
  const shellMatches =
    request.shell === (desktop?.platform === "win32" ? "powershell" : "sh")
  const runLocal = shellMatches && desktop?.runLocalSandbox
  const [sandbox, setSandbox] = useState(defaultSandbox)
  const [pickFolder, setPickFolder] = useState(false)
  const [failed, setFailed] = useState(false)
  const [secret, setSecret] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!request.expires_at) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [request.expires_at])
  const expired = !!request.expires_at && request.expires_at * 1000 <= now
  const question = request.questions[step]
  const progressLabel = t("common.questionProgress", {
    current: step + 1,
    total: request.questions.length,
  })
  const disabled = expired || submitting
  const missing =
    failed && typeof answers.output === "string"
      ? missingDependency(answers.output)
      : undefined
  const itemDefinitions = useMemo(
    () =>
      request.questions.map((item) => ({
        name: item.id,
        disabled,
        required: item.required,
        choices: item.options.map((option) => ({
          value: option.id,
          disabled,
        })),
      })),
    [disabled, request.questions]
  )
  const complete = (item: InputQuestion) =>
    inputQuestionComplete(item, { answers })
  const valid =
    request.kind === "secret" ? !!secret : request.questions.every(complete)
  const submit = async (
    cancelled = false,
    useCloud = false,
    auto?: SandboxStatus
  ) => {
    if (disabled) return
    setSubmitting(true)
    setError("")
    try {
      let reply = useCloud ? { use_cloud: "yes" } : answers
      if (!cancelled && request.kind === "local_mcp") {
        const source = currentAccountSource()
        const {
          mcp_tool: tool,
          mcp_arguments: args,
          expires_at: expiresAt,
        } = request
        if (
          !source ||
          !tool ||
          !args ||
          !expiresAt ||
          !desktop?.callLocalMcp ||
          ownerKey !== dataSourceKey()
        )
          return
        if (!answers.output) {
          const pending = await pendingInputRequests(conversationId)
          if (
            ownerKey !== dataSourceKey() ||
            !pending.items.some(
              (item) =>
                item.request_id === request.request_id &&
                item.status === "pending" &&
                item.kind === "local_mcp" &&
                item.mcp_tool === tool &&
                item.mcp_arguments === args &&
                item.expires_at === expiresAt
            )
          ) {
            onResolved?.("cancelled")
            return
          }
          const output = await desktop.callLocalMcp({
            source,
            requestId: request.request_id,
            expiresAt,
            tool,
            arguments: args,
          })
          if (ownerKey === dataSourceKey()) setAnswers({ output })
          return
        }
      }
      if (
        !cancelled &&
        !useCloud &&
        request.kind === "local_sandbox" &&
        !answers.output
      ) {
        const { command, expires_at } = request
        if (!runLocal || !command || !expires_at) return
        const source = currentAccountSource()
        if (!source) throw new Error(t("common.sandboxUnavailable"))
        const pending = await pendingInputRequests(conversationId)
        if (
          !pending.items.some(
            (item) =>
              item.request_id === request.request_id &&
              item.status === "pending" &&
              item.kind === "local_sandbox" &&
              item.shell === request.shell &&
              item.command === command &&
              item.expires_at === expires_at
          )
        ) {
          onResolved?.("cancelled")
          return
        }
        const { network, tools, heavy } = auto ?? sandbox
        const result = await runLocal({
          command,
          expiresAt: expires_at,
          requestId: request.request_id,
          source,
          conversationId,
          network,
          tools,
          heavy,
          pickFolder,
          approvedOnly: !!auto,
        }).catch((cause: unknown) => {
          setFailed(true)
          const detail = cause instanceof Error ? cause.message : String(cause)
          throw new Error(t("common.sandboxUnavailable") + " " + detail)
        })
        if (!result) return
        reply = { output: result.output }
        setAnswers(reply)
        setFailed(result.failed)
        const current = currentAccountSource()
        if (
          !result.share ||
          current?.accountId !== source.accountId ||
          current.backendUrl !== source.backendUrl
        )
          return
      }
      await answerInputRequest(
        conversationId,
        request.request_id,
        cancelled
          ? { cancelled: true }
          : request.kind === "secret"
            ? { secret }
            : { answers: reply }
      )
      setSecret("")
      onResolved?.(cancelled ? "cancelled" : "answered")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSubmitting(false)
    }
  }
  const resumeSandbox = useEffectEvent((status: SandboxStatus) => {
    if (disabled || answers.output) return
    setSandbox(status)
    if (status.approved) void submit(false, false, status)
  })
  useEffect(() => {
    if (
      !runLocal ||
      request.kind !== "local_sandbox" ||
      request.status !== "pending"
    )
      return
    const source = currentAccountSource()
    if (!source) return
    let cancelled = false
    void desktop
      ?.sandboxStatus?.({ source, conversationId })
      .then((status) => {
        if (!cancelled && status) resumeSandbox(status)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [
    conversationId,
    request.kind,
    request.status,
    request.request_id,
    desktop,
    runLocal,
  ])
  const resetSandbox = async () => {
    const source = currentAccountSource()
    if (!source) return
    await desktop?.resetSandbox?.({ source, conversationId })
    setSandbox(defaultSandbox)
    setPickFolder(false)
    setError("")
  }
  const select = (item: InputQuestion, id: string, checked: boolean) => {
    if (disabled) return
    setAnswers((current) => {
      if (item.kind !== "multiple") {
        return { ...current, [item.id]: id }
      }
      const selected = Array.isArray(current[item.id])
        ? (current[item.id] as string[])
        : []
      return {
        ...current,
        [item.id]: checked
          ? selected.includes(id)
            ? selected
            : [...selected, id]
          : selected.filter((value) => value !== id),
      }
    })
  }
  const clearQuestion = (id: string) => {
    setAnswers((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }
  const changeItem = (name: string) => {
    const index = request.questions.findIndex((item) => item.id === name)
    if (index >= 0) setStep(index)
  }
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (disabled || !valid) return
    void submit()
  }
  return (
    <section
      data-slot="input-request"
      className="w-full min-w-0 rounded-xl border bg-background p-4"
      aria-label={request.title ?? request.request_id}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <strong>
          {request.kind === "local_sandbox"
            ? t("common.localSandbox")
            : request.title}
        </strong>
        <div className="flex items-center gap-1">
          <span
            role="status"
            data-slot="input-request-status"
            className="text-xs text-muted-foreground"
          >
            {t(
              expired
                ? "common.requestExpired"
                : submitting
                  ? "common.submitting"
                  : "common.waitingForAnswer"
            )}
          </span>
          {!expired && (
            <TooltipIconButton
              type="button"
              tooltip={t("common.cancelInputRequest")}
              disabled={submitting}
              onClick={() => void submit(true)}
              className="size-5 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </TooltipIconButton>
          )}
        </div>
      </div>
      {request.status === "pending" ? (
        <>
          {request.kind === "local_mcp" ? (
            <div className="space-y-3">
              <p className="text-sm break-all">
                {localLabel ?? t("common.localMcpUnavailable")}
              </p>
              <pre
                dir="ltr"
                className="max-h-52 overflow-auto rounded-md bg-muted p-3 text-sm break-all whitespace-pre-wrap"
              >
                {answers.output ?? request.mcp_arguments}
              </pre>
              <FieldDescription>
                {t(
                  answers.output
                    ? "common.localMcpReview"
                    : "common.localMcpConfirm"
                )}
              </FieldDescription>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => void submit(true)}
                >
                  {t("common.cancelInputRequest")}
                </Button>
                <Button
                  type="button"
                  disabled={
                    disabled ||
                    !desktop?.callLocalMcp ||
                    (!answers.output && !localLabel)
                  }
                  onClick={() => void submit()}
                >
                  {t(
                    answers.output ? "common.sendSandboxOutput" : "common.run"
                  )}
                </Button>
              </div>
            </div>
          ) : request.kind === "local_sandbox" ? (
            <div className="space-y-3">
              <code className="text-xs text-muted-foreground">
                {request.shell === "powershell"
                  ? "Windows · PowerShell"
                  : "/bin/sh"}
              </code>
              <pre
                className="max-h-52 overflow-auto rounded-md bg-muted p-3 text-sm break-all whitespace-pre-wrap"
                dir="ltr"
              >
                {request.command}
              </pre>
              <FieldDescription>
                {t(
                  desktop && !shellMatches
                    ? "common.sandboxShellMismatch"
                    : runLocal
                      ? "hints.localSandbox"
                      : "common.sandboxDesktopRequired"
                )}
              </FieldDescription>
              {runLocal && !answers.output && (
                <fieldset disabled={disabled} className="space-y-2 text-sm">
                  <legend className="mb-1 break-all">
                    {t("common.sandboxFolder")} ·{" "}
                    {sandbox.folder ?? t("common.sandboxTemp")}
                  </legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={pickFolder}
                        onChange={(e) => setPickFolder(e.target.checked)}
                      />
                      {t("common.sandboxChoose")}
                    </label>
                    {(["network", "tools", "heavy"] as const).map((option) => (
                      <label key={option} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={sandbox[option]}
                          onChange={(e) =>
                            setSandbox({
                              ...sandbox,
                              [option]: e.target.checked,
                            })
                          }
                        />
                        {t(
                          option === "network"
                            ? "common.sandboxNetwork"
                            : option === "tools"
                              ? "common.sandboxTools"
                              : "common.sandboxHeavy"
                        )}
                      </label>
                    ))}
                  </div>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() =>
                      void resetSandbox().catch(() =>
                        setError(t("common.sandboxUnavailable"))
                      )
                    }
                  >
                    {t("common.sandboxReset")}
                  </Button>
                </fieldset>
              )}
              {missing && !missing.need ? (
                <Alert>
                  <CircleHelpIcon />
                  <AlertTitle className="wrap-anywhere">
                    {t("setup.manual", { name: missing.name })}
                  </AlertTitle>
                  <AlertDescription>{t("setup.manualHint")}</AlertDescription>
                </Alert>
              ) : failed && answers.output ? (
                <FieldDescription>{t("common.sandboxFailed")}</FieldDescription>
              ) : null}
              {answers.output && (
                <pre
                  className="max-h-60 overflow-auto rounded-md bg-muted p-3 text-sm break-all whitespace-pre-wrap"
                  dir="ltr"
                >
                  {answers.output}
                </pre>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                {request.cloud_available && (failed || !runLocal) && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => void submit(false, true)}
                  >
                    {t("common.sandboxCloud")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => void submit(true)}
                >
                  {t("common.cancelInputRequest")}
                </Button>
                <Button
                  type="button"
                  disabled={disabled || !runLocal}
                  onClick={() => void submit()}
                >
                  {t(
                    answers.output
                      ? "common.sendSandboxOutput"
                      : "common.reviewCommand"
                  )}
                </Button>
              </div>
            </div>
          ) : request.kind === "secret" ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                if (disabled || !valid) return
                void submit()
              }}
            >
              <Field>
                <FieldLabel htmlFor={`secret-${request.request_id}`}>
                  {request.secret?.label}
                </FieldLabel>
                <FieldDescription>{request.secret?.purpose}</FieldDescription>
                <Input
                  id={`secret-${request.request_id}`}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={secret}
                  disabled={disabled}
                  onChange={(event) => setSecret(event.target.value)}
                />
                <FieldDescription>
                  {t("common.secretRequestHint")}
                </FieldDescription>
              </Field>
              <div className="flex justify-end">
                <Button type="submit" disabled={disabled || !valid}>
                  {t("common.submit")}
                </Button>
              </div>
            </form>
          ) : (
            <Questionnaire
              className="min-w-0"
              items={itemDefinitions}
              item={question?.id}
              onItemChange={changeItem}
              shortcuts="numbers"
              onSubmit={handleSubmit}
            >
              <QuestionnaireProgress aria-valuetext={progressLabel}>
                {progressLabel}
              </QuestionnaireProgress>
              {request.questions.map((item) => {
                const answer = answers[item.id]
                const selected = Array.isArray(answer)
                  ? answer
                  : answer
                    ? [answer]
                    : []
                return (
                  <QuestionnaireItem
                    key={item.id}
                    name={item.id}
                    multiple={item.kind === "multiple"}
                    required={item.required}
                    disabled={disabled}
                  >
                    <QuestionnaireTitle>{item.prompt}</QuestionnaireTitle>
                    <QuestionnaireChoices>
                      {item.options.map((option) => (
                        <QuestionnaireChoice
                          key={option.id}
                          value={option.id}
                          checked={selected.includes(option.id)}
                          disabled={disabled}
                          onChange={(event) =>
                            select(item, option.id, event.target.checked)
                          }
                        >
                          <span className="font-medium">{option.label}</span>
                        </QuestionnaireChoice>
                      ))}
                      {item.kind === "text" && (
                        <QuestionnaireInput
                          aria-label={item.prompt}
                          placeholder={t("common.customAnswer")}
                          value={String(answer ?? "")}
                          disabled={disabled}
                          onChange={(event) =>
                            setAnswers((current) => ({
                              ...current,
                              [item.id]: event.target.value,
                            }))
                          }
                        />
                      )}
                    </QuestionnaireChoices>
                    <QuestionnaireError>
                      {item.required
                        ? t("common.answerRequired")
                        : t("common.answerOptional")}
                    </QuestionnaireError>
                  </QuestionnaireItem>
                )
              })}
              <QuestionnaireActions>
                <QuestionnairePrevious disabled={submitting}>
                  {t("common.previousStep")}
                </QuestionnairePrevious>
                <QuestionnaireSkip
                  disabled={submitting}
                  onClick={() => question && clearQuestion(question.id)}
                >
                  {t("common.skip")}
                </QuestionnaireSkip>
                <QuestionnaireNext disabled={submitting}>
                  {t("common.nextStep")}
                </QuestionnaireNext>
                <QuestionnaireSubmit disabled={disabled || !valid}>
                  {t("common.submit")}
                </QuestionnaireSubmit>
              </QuestionnaireActions>
            </Questionnaire>
          )}
        </>
      ) : null}
      {error && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
/**
 * 正文里的提问卡片：提问和回答都渲染在发起提问的那条消息上
 */
export function MessageInputRequests() {
  const conversationId = useConversationId()
  const message = useChatMessage()
  const { mode, finalId } = useContext(TurnContentContext)
  const [resolved, setResolved] = useState<string[]>([])
  const requests = useMemo(() => messageInputRequests(message), [message])
  const visible = useMemo(() => {
    if (mode === "approval" || mode === "approval-denied") return []
    // 最终答复里的提问卡片渲染在气泡中，执行过程里不再重复
    if (mode === "work" && message.id === finalId) return []
    // 回答之后不再保留提问卡片
    return requests.filter(
      (request) =>
        request.status === "pending" && !resolved.includes(request.request_id)
    )
  }, [mode, finalId, message.id, requests, resolved])
  if (!conversationId || !visible.length) return null
  return (
    <div
      data-slot="message-input-requests"
      className="mt-2 flex min-w-0 flex-col gap-3"
    >
      {visible.map((request) => (
        <InputRequestPanel
          key={request.request_id}
          request={request}
          conversationId={conversationId}
          onResolved={() =>
            setResolved((current) => [...current, request.request_id])
          }
        />
      ))}
    </div>
  )
}

/**
 * 兜底展示：服务端还有待回答的请求，但对话正文里没有对应消息
 */
export function PendingInputRequests() {
  const conversationId = useConversationId()
  const messages = useChatRuntimeState((s) => s.thread.messages)
  const { pendingInputRequests: stored, removePendingInputRequest } =
    useConversationAuxiliary()
  const [resolved, setResolved] = useState<string[]>([])
  const anchored = useMemo(() => collectInputRequests(messages), [messages])
  const requests = useMemo(() => {
    const anchoredIds = new Set(anchored.map((item) => item.request.request_id))
    return pendingInputRequestList(
      mergeInputRequestLists(stored, anchored)
    ).filter(
      (request) =>
        !anchoredIds.has(request.request_id) &&
        !resolved.includes(request.request_id)
    )
  }, [stored, anchored, resolved])
  if (!conversationId || !requests.length) return null
  return (
    <div
      data-slot="pending-input-requests"
      className="mb-3 flex w-full min-w-0 flex-col gap-3"
    >
      {requests.map((request) => (
        <InputRequestPanel
          key={request.request_id}
          request={request}
          conversationId={conversationId}
          onResolved={() => {
            setResolved((current) => [...current, request.request_id])
            removePendingInputRequest(request.request_id)
          }}
        />
      ))}
    </div>
  )
}
