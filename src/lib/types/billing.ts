export type BillingDecimal = number | string

export type BillingBudgetWindow =
  "conversation" | "day" | "month" | "run" | "total"

export type BillingLedgerStatus =
  "billed" | "exempt" | "provider_cost" | "unpriced"

export type BillingTransactionType =
  "adjust" | "consume" | "recharge" | "refund"

export type PageResult<T> = {
  items: T[]
  total: number
  page: number
  size: number
  total_pages: number
}

export type BillingQuote = {
  requires_balance: boolean
  exempt: boolean
}

export type BillingAccount = {
  id: number
  user_id: number
  balance: BillingDecimal
  currency: string
  version: number
  created_time: string
  updated_time: string | null
}

export type BillingCurrency = {
  settlement_currency: string
  code: string
  symbol: string
  symbol_position: "prefix" | "suffix"
  rate: BillingDecimal
  decimals: number
}

export type BillingSummary = {
  start_time: string | null
  end_time: string | null
  usage_count: number
  input_tokens: number
  output_tokens: number
  cache_read_tokens: number
  cache_write_tokens: number
  output_reasoning_tokens: number
  generated_images: number
  provider_cost: BillingDecimal
  billed_cost: BillingDecimal
}

export type BillingLedgerItem = {
  id: number
  source_message_id: number | null
  source_response_index: number
  user_id: number
  conversation_id: string | null
  usage_source: "message" | "prompt_polish" | "vision_ocr"
  provider_id: number
  model_id: string
  run_id: string | null
  usage_time: string
  input_tokens: number
  output_tokens: number
  cache_read_tokens: number
  cache_write_tokens: number
  input_audio_tokens: number
  output_audio_tokens: number
  cache_audio_read_tokens: number
  output_reasoning_tokens: number
  generated_images: number
  provider_cost: BillingDecimal | null
  billed_cost: BillingDecimal
  price_multiplier: BillingDecimal
  price_window: string | null
  price_tier: string | null
  price_id: number | null
  status: BillingLedgerStatus
  created_time: string
}

export type BillingTransactionItem = {
  id: number
  account_id: number
  user_id: number
  transaction_type: BillingTransactionType
  amount: BillingDecimal
  balance_after: BillingDecimal
  currency: string
  reference_type: string
  reference_id: string
  remark: string | null
  created_time: string
}

export type BillingBudgetItem = {
  id: number
  scope: "user" | "group"
  shared_id: number | null
  window: BillingBudgetWindow
  usd_limit: BillingDecimal | null
  token_limit: number | null
  warn_at: number | null
  remaining_usd: BillingDecimal | null
  remaining_tokens: number | null
  reset_at: string | null
  warning: boolean
  exhausted: boolean
}
