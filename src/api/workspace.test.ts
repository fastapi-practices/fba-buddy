import { afterEach, describe, expect, it, vi } from "vitest"

import { apiBlobRequest, apiRequest } from "@/api/http"
import {
  createMyKnowledgeBase,
  listMyKnowledgeBases,
  listKnowledgeBasesWithDocuments,
  listKnowledgeDocuments,
  getKnowledgeDocument,
  downloadArtifact,
} from "@/api/workspace"

vi.mock("@/api/http", () => ({
  apiBlobRequest: vi.fn(),
  apiRequest: vi.fn(),
}))

afterEach(() => {
  vi.resetAllMocks()
})

describe("knowledge base API", () => {
  it("lists owned knowledge bases and returns the newly created base", async () => {
    const base = { id: 23, name: "产品资料", description: null, user_id: 7 }
    vi.mocked(apiRequest)
      .mockResolvedValueOnce([base])
      .mockResolvedValueOnce(base)

    await expect(listMyKnowledgeBases()).resolves.toEqual([base])
    await expect(createMyKnowledgeBase({ name: base.name })).resolves.toEqual(
      base
    )
    expect(apiRequest).toHaveBeenNthCalledWith(1, "/knowledges/me")
    expect(apiRequest).toHaveBeenNthCalledWith(2, "/knowledges/me", {
      method: "POST",
      body: JSON.stringify({ name: base.name }),
    })
  })

  it("keeps documents scoped to their library and adds the current library name", async () => {
    const bases = [
      { id: 10, name: "内置资料", user_id: 0, description: null },
      { id: 23, name: "产品资料", user_id: 7, description: null },
    ]
    const document = {
      id: 101,
      knowledge_base_id: 23,
      title: "手册",
      content: "正文",
      source: null,
      file_type: "txt",
    }
    vi.mocked(apiRequest)
      .mockResolvedValueOnce(bases)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([document])

    await expect(listKnowledgeBasesWithDocuments()).resolves.toEqual([
      { ...bases[0], documents: [] },
      {
        ...bases[1],
        documents: [{ ...document, knowledge_base_name: "产品资料" }],
      },
    ])
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      "/knowledges/10/documents/all?include_content=true"
    )
    expect(apiRequest).toHaveBeenNthCalledWith(
      3,
      "/knowledges/23/documents/all?include_content=true"
    )
  })
})

describe("knowledge document API", () => {
  it("lists document summaries without bodies and fetches a body on demand", async () => {
    vi.mocked(apiRequest).mockResolvedValue([])
    await listKnowledgeDocuments(7)
    expect(apiRequest).toHaveBeenLastCalledWith(
      "/knowledges/7/documents/all?include_content=false"
    )

    const document = { id: 9, title: "手册", file_type: "txt" }
    vi.mocked(apiRequest).mockResolvedValue(document)
    await expect(getKnowledgeDocument(7, 9)).resolves.toEqual(document)
    expect(apiRequest).toHaveBeenLastCalledWith("/knowledges/7/documents/9", {
      signal: undefined,
    })
  })
})

describe("artifact api", () => {
  it("downloads artifacts through the authenticated blob API and preserves cancellation", async () => {
    const controller = new AbortController()
    const blob = new Blob(["report"])
    vi.mocked(apiBlobRequest).mockResolvedValueOnce(blob)
    await expect(downloadArtifact(9, controller.signal)).resolves.toBe(blob)
    expect(apiBlobRequest).toHaveBeenCalledWith("/artifacts/9/content", {
      signal: controller.signal,
      silent: true,
    })
  })
})
