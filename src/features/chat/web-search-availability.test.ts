import { expect, it } from "vitest"
import { webSearchBlockReason } from "./web-search-availability"

it("only offers web search when the service and model can work together", () => {
  const service = { available: true, requires_tools: true }
  expect(webSearchBlockReason(service, true)).toBeNull()
  expect(webSearchBlockReason(service, false)).toBe("common.searchNeedsTools")
  expect(
    webSearchBlockReason({ ...service, requires_tools: false }, false)
  ).toBeNull()
  expect(webSearchBlockReason({ ...service, available: false }, true)).toBe(
    "common.searchUnavailable"
  )
})
