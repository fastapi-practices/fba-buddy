import { apiRequest } from "@/api/http"
import type {
  BillingAccount,
  BillingBudgetItem,
  BillingCurrency,
  BillingLedgerItem,
  BillingSummary,
  BillingTransactionItem,
  PageResult,
} from "@/lib/types"

export type BillingRange = {
  start_time?: string
  end_time?: string
}

export type BillingPageQuery = BillingRange & {
  page?: number
  size?: number
}

function withQuery(path: string, params: Record<string, number | string>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    query.set(key, String(value))
  }
  const search = query.size > 0 ? `?${query.toString()}` : ""
  return `${path}${search}`
}

function pageParams(query: BillingPageQuery) {
  const params: Record<string, number | string> = {
    page: query.page ?? 1,
    size: query.size ?? 20,
  }
  if (query.start_time) params.start_time = query.start_time
  if (query.end_time) params.end_time = query.end_time
  return params
}

/* 计费是可选插件：没开通账户时接口返回 404，属于正常状态，不能弹全局错误 */
const BILLING_REQUEST = { silent: true } as const

export function getBillingCurrency() {
  return apiRequest<BillingCurrency>(
    "/ai-buddy-billing/currency",
    BILLING_REQUEST
  )
}

export function getBillingAccount() {
  return apiRequest<BillingAccount>(
    "/ai-buddy-billing/accounts/me",
    BILLING_REQUEST
  )
}

export function getBillingSummary(range: BillingRange = {}) {
  const params: Record<string, number | string> = {}
  if (range.start_time) params.start_time = range.start_time
  if (range.end_time) params.end_time = range.end_time
  return apiRequest<BillingSummary>(
    withQuery("/ai-buddy-billing/summary", params),
    BILLING_REQUEST
  )
}

export function listBillingLedger(query: BillingPageQuery = {}) {
  return apiRequest<PageResult<BillingLedgerItem>>(
    withQuery("/ai-buddy-billing/ledger", pageParams(query)),
    BILLING_REQUEST
  )
}

export function listBillingTransactions(query: BillingPageQuery = {}) {
  return apiRequest<PageResult<BillingTransactionItem>>(
    withQuery("/ai-buddy-billing/accounts/transactions", pageParams(query)),
    BILLING_REQUEST
  )
}

export function listBillingBudgets(query: BillingPageQuery = {}) {
  return apiRequest<PageResult<BillingBudgetItem>>(
    withQuery("/ai-buddy-billing/budgets", pageParams(query)),
    BILLING_REQUEST
  )
}
