import type { WebSearchAvailability } from "@/lib/types/tools"

export function webSearchBlockReason(
  service: WebSearchAvailability | undefined,
  supportsTools: boolean
) {
  if (!service?.available) return "common.searchUnavailable"
  if (service.requires_tools && !supportsTools) return "common.searchNeedsTools"
  return null
}
