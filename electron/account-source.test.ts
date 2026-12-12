import { expect, it } from "vitest"
import { accountSourceHash, normalizeAccountSource } from "./account-source"

it("isolates account buckets by backend and account", () => {
  const source = { backendUrl: "https://ONE.test/api/v1/", accountId: "1" }
  expect(normalizeAccountSource(source).backendUrl).toBe(
    "https://one.test/api/v1"
  )
  expect(accountSourceHash(source)).toBe(
    accountSourceHash({ ...source, backendUrl: "https://one.test/api/v1" })
  )
  const key = accountSourceHash(source)
  expect(key).not.toBe(accountSourceHash({ ...source, accountId: "2" }))
  expect(key).not.toBe(
    accountSourceHash({ ...source, backendUrl: "https://two.test/api/v1" })
  )
  for (const backendUrl of [
    "file:///private",
    "https://user:secret@one.test",
    "https://one.test?token=secret",
    "https://one.test#other",
  ])
    expect(() => accountSourceHash({ ...source, backendUrl })).toThrow()
})
