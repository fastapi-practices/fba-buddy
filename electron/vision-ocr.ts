export type VisionOcrAddon = {
  extractText: (data: Buffer, ext: string) => string
}

export const VISION_OCR_MAX_BYTES = 100 * 1024 * 1024

const VISION_OCR_EXTENSIONS = new Set([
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

/** 规范本地 OCR 支持的文件扩展名，不支持时返回 null */
export function normalizeVisionOcrExt(value: unknown): string | null {
  if (typeof value !== "string") return null
  const ext = value.trim().toLowerCase().replace(/^\./, "")
  return VISION_OCR_EXTENSIONS.has(ext) ? ext : null
}
