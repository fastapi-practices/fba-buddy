import { expect, it } from "vitest"
import { webSearchButtonState } from "./web-search-availability"

it("hides the search button until the service confirms availability", () => {
  expect(webSearchButtonState(undefined, true)).toBe("hidden")
  expect(
    webSearchButtonState({ available: false, requires_tools: true }, true)
  ).toBe("hidden")
})

it("disables the search button only when the model lacks required tools", () => {
  const service = { available: true, requires_tools: true }
  expect(webSearchButtonState(service, true)).toBe("ready")
  expect(webSearchButtonState(service, false)).toBe("disabled")
  expect(
    webSearchButtonState({ ...service, requires_tools: false }, false)
  ).toBe("ready")
})
