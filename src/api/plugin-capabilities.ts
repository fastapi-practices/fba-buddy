import { ApiError } from "@/api/http"

export type OptionalPluginState =
  "available" | "missing" | "disabled" | "unavailable"

export function classifyOptionalPluginError(
  error: unknown,
  pluginName: string
): Exclude<OptionalPluginState, "available"> {
  if (!(error instanceof ApiError)) return "unavailable"
  if (error.code === 404) return "missing"
  if (
    error.code === 500 &&
    error.message.includes(pluginName) &&
    error.message.includes("未启用")
  ) {
    return "disabled"
  }
  return "unavailable"
}
