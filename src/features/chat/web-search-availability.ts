import type { WebSearchAvailability } from "@/lib/types/tools"

export function webSearchButtonState(
  service: WebSearchAvailability | undefined,
  supportsTools: boolean
) {
  if (!service?.available) return "hidden"
  if (service.requires_tools && !supportsTools) return "disabled"
  return "ready"
}
