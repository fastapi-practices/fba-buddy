import type { PermissionProfileId } from "@/lib/types"

export type AccessPolicy = "default" | PermissionProfileId

// 雪花 ID 在接口中按十进制字符串传输，不能转成浮点数
export function isPermissionProfileId(
  value: unknown
): value is PermissionProfileId {
  return typeof value === "number"
    ? Number.isSafeInteger(value) && value > 0
    : typeof value === "string" && /^[1-9]\d*$/.test(value)
}

export function accessPolicyFrom(value: unknown): AccessPolicy | null {
  return value === "default" || isPermissionProfileId(value) ? value : null
}
