"use client"

import type { ReactNode } from "react"
import type { DirectiveInput } from "@/features/chat/directive-formatter"
import { directiveIcon } from "@/features/chat/directive-icons"

/** Inline chip used by both message Directive text and the composer editor. */
export function DirectiveTextChip({
  type,
  id,
  label,
  children,
}: DirectiveInput & { children?: ReactNode }) {
  const Icon = directiveIcon(type)
  return (
    <span
      data-slot="directive-text-chip"
      data-directive-type={type}
      data-directive-id={id}
      className="directive-chip"
    >
      <Icon aria-hidden className="directive-chip-icon" />
      <span className="directive-chip-label" title={label}>
        {label}
      </span>
      {children}
    </span>
  )
}
