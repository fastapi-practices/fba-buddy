import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ReceiptTextIcon } from "lucide-react"
import { useMemo } from "react"

import {
  getBillingAccount,
  getBillingSummary,
  listBillingBudgets,
  listBillingLedger,
  listBillingTransactions,
} from "@/api/billing"
import { ApiError, apiErrorMessage } from "@/api/http"
import { queryKeys } from "@/api/query-keys"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field"
import { isBalanceExhausted } from "@/features/chat/billing-balance"
import {
  formatBillingAmount,
  formatBillingPercent,
  formatBillingTokens,
} from "@/features/settings/billing-format"
import {
  SettingsBlock,
  SettingsCard,
  SettingsPageHeader,
  SETTINGS_ROW_CLASS,
} from "@/features/settings/settings-card"
import { formatWorkspaceTime } from "@/features/workspace/workspace-records"
import { useT } from "@/hooks/use-t"
import type { TranslationKey } from "@/lib/i18n"
import { useAccountSourceStore } from "@/lib/account-source"
import { getLocale } from "@/lib/runtime"
import type {
  BillingBudgetWindow,
  BillingCurrency,
  BillingLedgerItem,
  BillingLedgerStatus,
  BillingTransactionType,
} from "@/lib/types"

const RANGE_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000
const RECENT_LIMIT = 10
const USAGE_SOURCE_KEYS: Record<BillingLedgerItem["usage_source"], TranslationKey> = {
  message: "billing.usageSource.message",
  prompt_polish: "billing.usageSource.promptPolish",
  vision_ocr: "billing.usageSource.visionOcr",
}

function rangeStart(days: number) {
  return new Date(Date.now() - days * DAY_MS).toISOString()
}

export function BillingSettings({ currency }: { currency: BillingCurrency }) {
  const t = useT()
  const locale = getLocale()
  const epoch = useAccountSourceStore((state) => state.epoch)
  const queryClient = useQueryClient()
  const startTime = useMemo(() => rangeStart(RANGE_DAYS), [])
  const account = useQuery({
    queryKey: queryKeys.billingAccount(epoch),
    queryFn: getBillingAccount,
    retry: false,
  })
  const accountMissing =
    account.error instanceof ApiError && account.error.code === 404
  /* 没有计费账户时其余接口同样没有数据，不必挨个请求 */
  const enabled = account.data != null
  const summary = useQuery({
    queryKey: queryKeys.billingSummary(epoch, startTime),
    queryFn: () => getBillingSummary({ start_time: startTime }),
    enabled,
  })
  const budgets = useQuery({
    queryKey: queryKeys.billingBudgets(epoch),
    queryFn: () => listBillingBudgets({ size: 50 }),
    enabled,
  })
  const ledger = useQuery({
    queryKey: queryKeys.billingLedger(epoch),
    queryFn: () =>
      listBillingLedger({ size: RECENT_LIMIT, start_time: startTime }),
    enabled,
  })
  const transactions = useQuery({
    queryKey: queryKeys.billingTransactions(epoch),
    queryFn: () => listBillingTransactions({ size: RECENT_LIMIT }),
    enabled,
  })
  const time = (value: null | string | undefined) =>
    value ? formatWorkspaceTime(value, locale) : ""

  if (accountMissing) {
    return (
      <div className="flex flex-1 flex-col gap-8">
        <SettingsPageHeader title={t("common.usageAndBilling")} />
        <Empty className="flex-1">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ReceiptTextIcon />
            </EmptyMedia>
            <EmptyTitle>{t("billing.noAccount")}</EmptyTitle>
            <EmptyDescription>{t("billing.noAccountHint")}</EmptyDescription>
          </EmptyHeader>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void queryClient.invalidateQueries({
                queryKey: queryKeys.billingCurrency(epoch),
              })
              void account.refetch()
            }}
          >
            {t("common.retry")}
          </Button>
        </Empty>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-8">
      <SettingsPageHeader title={t("common.usageAndBilling")} />
      <SettingsBlock
        description={t("common.usageBillingDescription")}
        title={t("billing.account")}
      >
        <SettingsCard>
          <Field orientation="horizontal" className={SETTINGS_ROW_CLASS}>
            <FieldContent>
              <FieldLabel>{t("billing.balance")}</FieldLabel>
              <FieldDescription>
                {account.data
                  ? formatBillingAmount(account.data.balance, currency)
                  : account.isLoading
                    ? t("common.loading")
                    : t("billing.emptyAccount")}
              </FieldDescription>
              {account.data && isBalanceExhausted(account.data.balance) ? (
                <FieldDescription className="text-destructive">
                  {t("billing.balanceBlockedHint")}
                </FieldDescription>
              ) : null}
            </FieldContent>
          </Field>
          <Field orientation="horizontal" className={SETTINGS_ROW_CLASS}>
            <FieldContent>
              <FieldLabel>{t("billing.updatedTime")}</FieldLabel>
              <FieldDescription>
                {time(account.data?.updated_time ?? account.data?.created_time)}
              </FieldDescription>
            </FieldContent>
          </Field>
        </SettingsCard>
        {account.isError && !accountMissing ? (
          <QueryError
            message={apiErrorMessage(account.error)}
            onRetry={() => void account.refetch()}
          />
        ) : null}
      </SettingsBlock>
      <SettingsBlock title={t("billing.rangeSummary")}>
        <Card size="sm">
          <CardContent className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
            <Stat
              label={t("billing.billedCost")}
              value={formatBillingAmount(
                summary.data?.billed_cost ?? null,
                currency
              )}
            />
            <Stat
              label={t("billing.providerCost")}
              value={formatBillingAmount(
                summary.data?.provider_cost ?? null,
                currency
              )}
            />
            <Stat
              label={t("billing.usageCount")}
              value={formatBillingTokens(summary.data?.usage_count ?? null)}
            />
            <Stat
              label={t("billing.inputTokens")}
              value={formatBillingTokens(summary.data?.input_tokens ?? null)}
            />
            <Stat
              label={t("billing.outputTokens")}
              value={formatBillingTokens(summary.data?.output_tokens ?? null)}
            />
            <Stat
              label={t("billing.reasoningTokens")}
              value={formatBillingTokens(
                summary.data?.output_reasoning_tokens ?? null
              )}
            />
            <Stat
              label={t("billing.generatedImages")}
              value={formatBillingTokens(
                summary.data?.generated_images ?? null
              )}
            />
          </CardContent>
        </Card>
        {summary.isError ? (
          <QueryError
            message={apiErrorMessage(summary.error)}
            onRetry={() => void summary.refetch()}
          />
        ) : null}
      </SettingsBlock>
      <SettingsBlock title={t("billing.budgets")}>
        {budgets.data && budgets.data.items.length > 0 ? (
          <SettingsCard>
            {budgets.data.items.map((budget) => (
              <Field
                key={budget.id}
                orientation="horizontal"
                className={SETTINGS_ROW_CLASS}
              >
                <FieldContent>
                  <FieldLabel>{windowLabel(t, budget.window)}</FieldLabel>
                  <FieldDescription>
                    {[
                      budget.usd_limit
                        ? formatBillingAmount(budget.usd_limit, currency)
                        : null,
                      budget.token_limit
                        ? `${formatBillingTokens(budget.token_limit)} tokens`
                        : null,
                      budget.warn_at
                        ? `${t("billing.warnAt")} ${formatBillingPercent(budget.warn_at)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </FieldDescription>
                </FieldContent>
                <Badge variant={budget.status === 1 ? "default" : "secondary"}>
                  {budget.status === 1
                    ? t("billing.budgetEnabled")
                    : t("billing.budgetDisabled")}
                </Badge>
              </Field>
            ))}
          </SettingsCard>
        ) : (
          <EmptyCard
            loading={budgets.isLoading}
            text={t("billing.emptyBudgets")}
          />
        )}
        {budgets.isError ? (
          <QueryError
            message={apiErrorMessage(budgets.error)}
            onRetry={() => void budgets.refetch()}
          />
        ) : null}
      </SettingsBlock>
      <SettingsBlock title={t("billing.recentUsage")}>
        {ledger.data && ledger.data.items.length > 0 ? (
          <SettingsCard>
            {ledger.data.items.map((item) => (
              <Field
                key={item.id}
                orientation="horizontal"
                className={SETTINGS_ROW_CLASS}
              >
                <FieldContent>
                  <FieldLabel>{item.model_id}</FieldLabel>
                  <FieldDescription>
                    {[
                      time(item.usage_time),
                      t(USAGE_SOURCE_KEYS[item.usage_source]),
                      `${formatBillingTokens(item.input_tokens)} → ${formatBillingTokens(item.output_tokens)}`,
                      ledgerStatusLabel(t, item.status),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </FieldDescription>
                </FieldContent>
                <span className="text-sm tabular-nums">
                  {formatBillingAmount(item.billed_cost, currency)}
                </span>
              </Field>
            ))}
          </SettingsCard>
        ) : (
          <EmptyCard
            loading={ledger.isLoading}
            text={t("billing.emptyUsage")}
          />
        )}
        {ledger.isError ? (
          <QueryError
            message={apiErrorMessage(ledger.error)}
            onRetry={() => void ledger.refetch()}
          />
        ) : null}
      </SettingsBlock>
      <SettingsBlock title={t("billing.recentTransactions")}>
        {transactions.data && transactions.data.items.length > 0 ? (
          <SettingsCard>
            {transactions.data.items.map((item) => (
              <Field
                key={item.id}
                orientation="horizontal"
                className={SETTINGS_ROW_CLASS}
              >
                <FieldContent>
                  <FieldLabel>
                    {transactionTypeLabel(t, item.transaction_type)}
                  </FieldLabel>
                  <FieldDescription>
                    {[time(item.created_time), item.remark]
                      .filter(Boolean)
                      .join(" · ")}
                  </FieldDescription>
                </FieldContent>
                <span className="text-sm tabular-nums">
                  {formatBillingAmount(item.amount, currency)} →{" "}
                  {formatBillingAmount(item.balance_after, currency)}
                </span>
              </Field>
            ))}
          </SettingsCard>
        ) : (
          <EmptyCard
            loading={transactions.isLoading}
            text={t("billing.emptyTransactions")}
          />
        )}
        {transactions.isError ? (
          <QueryError
            message={apiErrorMessage(transactions.error)}
            onRetry={() => void transactions.refetch()}
          />
        ) : null}
      </SettingsBlock>
    </div>
  )
}

function windowLabel(
  t: ReturnType<typeof useT>,
  window: BillingBudgetWindow
): string {
  return t(`billing.window.${window}` as TranslationKey)
}

const LEDGER_STATUS_KEYS: Record<BillingLedgerStatus, TranslationKey> = {
  billed: "billing.ledgerStatus.billed",
  provider_cost: "billing.ledgerStatus.providerCost",
  unpriced: "billing.ledgerStatus.unpriced",
}

function ledgerStatusLabel(
  t: ReturnType<typeof useT>,
  status: BillingLedgerStatus
): string {
  return t(LEDGER_STATUS_KEYS[status])
}

function transactionTypeLabel(
  t: ReturnType<typeof useT>,
  type: BillingTransactionType
): string {
  return t(`billing.transactionType.${type}` as TranslationKey)
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium tabular-nums">{value}</span>
    </div>
  )
}

function EmptyCard({ loading, text }: { loading: boolean; text: string }) {
  const t = useT()
  return (
    <Card size="sm">
      <CardContent className="p-5 text-sm text-muted-foreground">
        {loading ? t("common.loading") : text}
      </CardContent>
    </Card>
  )
}

function QueryError({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  const t = useT()
  return (
    <Card size="sm">
      <CardContent className="flex items-center justify-between gap-3 p-5 text-sm text-destructive">
        <span>{message}</span>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      </CardContent>
    </Card>
  )
}
