import { describe, expect, it, vi } from "vitest"

import type { BuddyDesktopApi } from "@/shared/desktop"

import { extractKnowledgeTexts } from "@/features/workspace/knowledge-ocr"

function desktopWithOcr(
  extractText: (data: Uint8Array, ext: string) => Promise<string>
) {
  return { ocrExtractText: extractText } as unknown as BuddyDesktopApi
}

describe("extractKnowledgeTexts", () => {
  it("only sends images and PDFs to the local OCR", async () => {
    const extractText = vi.fn(async (_data: Uint8Array, ext: string) =>
      ext === "pdf" ? "合同正文" : "发票号码：123456"
    )
    const texts = await extractKnowledgeTexts(
      [
        new File(["image"], "发票.png", { type: "image/png" }),
        new File(["pdf"], "合同.pdf", { type: "application/pdf" }),
        new File(["text"], "说明.md", { type: "text/markdown" }),
      ],
      desktopWithOcr(extractText)
    )

    expect(extractText).toHaveBeenCalledTimes(2)
    expect(texts).toEqual({
      "发票.png": "发票号码：123456",
      "合同.pdf": "合同正文",
    })
  })

  it("returns an empty map without desktop OCR", async () => {
    await expect(
      extractKnowledgeTexts([new File(["image"], "a.png")], undefined)
    ).resolves.toEqual({})
  })

  it("skips files whose local OCR fails", async () => {
    const texts = await extractKnowledgeTexts(
      [new File(["image"], "a.png"), new File(["image"], "b.jpg")],
      desktopWithOcr(async (_data, ext) => {
        if (ext === "png") throw new Error("vision failed")
        return "b 文本"
      })
    )

    expect(texts).toEqual({ "b.jpg": "b 文本" })
  })
})
