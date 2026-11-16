import type { BuddyDesktopApi } from "@/shared/desktop"

const LOCAL_OCR_EXTENSIONS = new Set([
  "bmp",
  "gif",
  "jpeg",
  "jpg",
  "pdf",
  "png",
  "tif",
  "tiff",
  "webp",
])

function fileExtension(name: string): string {
  const index = name.lastIndexOf(".")
  return index > 0 ? name.slice(index + 1).toLowerCase() : ""
}

/**
 * 用桌面端的系统 OCR 提取图片和 PDF 文本
 * 没有桌面能力或识别失败时返回空对象，由服务端给出明确提示
 */
export async function extractKnowledgeTexts(
  files: File[],
  desktop: BuddyDesktopApi | undefined = typeof window === "undefined"
    ? undefined
    : window.buddyDesktop
): Promise<Record<string, string>> {
  const texts: Record<string, string> = {}
  if (!desktop?.ocrExtractText) return texts
  for (const file of files) {
    const ext = fileExtension(file.name)
    if (!LOCAL_OCR_EXTENSIONS.has(ext)) continue
    try {
      const data = new Uint8Array(await file.arrayBuffer())
      const text = (await desktop.ocrExtractText(data, ext)).trim()
      if (text) texts[file.name] = text
    } catch (error) {
      console.warn(`本地 OCR 失败: ${file.name}`, error)
    }
  }
  return texts
}
