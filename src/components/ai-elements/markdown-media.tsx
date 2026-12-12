"use client"

import { useState, useRef, type ComponentProps, type ReactNode } from "react"
import { ImageOffIcon } from "lucide-react"
import { ImageViewer } from "./image-viewer"
import { MediaPreview } from "./media-preview"
import { mediaKind } from "@/shared/file-reference"
import { useT } from "@/hooks/use-t"
import { cn } from "@/lib/utils"
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard"
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
} from "@/components/ui/context-menu"

export function MarkdownMedia({
  src = "",
  alt = "",
  standalone = false,
  ...props
}: Omit<ComponentProps<"img">, "src"> & {
  src?: string
  standalone?: boolean
}) {
  const t = useT()
  const url = /^(?:https?:|data:image\/|blob:|\/\/)/i.test(src) ? src : undefined
  if (!url)
    return (
      <span
        role="alert"
        className="inline-flex max-w-full items-center gap-2 rounded border p-2 text-sm text-muted-foreground"
      >
        <ImageOffIcon className="size-4" />
        {alt || t("common.couldNotLoadPreview")}
      </span>
    )
  const kind = mediaKind(src)
  if (kind === "audio" || kind === "video")
    return (
      <MediaActions source={src} alt={alt}>
        <MediaPreview
          inline
          key={url}
          src={url}
          video={kind === "video"}
          className="my-3 max-h-96 max-w-full rounded-lg"
        />
      </MediaActions>
    )
  return (
    <MediaActions source={src} alt={alt} preview>
      <MarkdownImage
        key={url}
        src={url}
        alt={alt}
        standalone={standalone}
        {...props}
      />
    </MediaActions>
  )
}

function MediaActions({
  source,
  alt,
  preview,
  children,
}: {
  source: string
  alt: string
  preview?: boolean
  children: ReactNode
}) {
  const t = useT()
  const root = useRef<HTMLSpanElement>(null)
  const { copyToClipboard } = useCopyToClipboard()
  const markdown = `![${alt.replace(/[\\[\]]/g, "\\$&")}](${source.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29")})`
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <span ref={root} className="inline-block max-w-full align-middle" />
        }
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuGroup>
          {preview ? (
            <ContextMenuItem
              onClick={() =>
                root.current
                  ?.querySelector<HTMLElement>(
                    '[data-slot="image-viewer-trigger"]'
                  )
                  ?.click()
              }
            >
              {t("common.showPreview")}
            </ContextMenuItem>
          ) : null}
          <ContextMenuItem onClick={() => copyToClipboard(source)}>
            {t("common.copyLink")}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => copyToClipboard(markdown)}>
            {t("common.copyMarkdown")}
          </ContextMenuItem>
        </ContextMenuGroup>
      </ContextMenuContent>
    </ContextMenu>
  )
}

function MarkdownImage({
  src,
  alt,
  standalone,
  className,
  ...props
}: ComponentProps<"img"> & { src: string; standalone: boolean }) {
  const t = useT()
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <ImageViewer src={src} alt={alt ?? ""} inline={!standalone}>
      <span
        className={cn(
          "relative inline-block max-w-full align-middle",
          standalone && !loaded && "my-3 h-40 w-64",
          failed && "rounded border p-2"
        )}
      >
        {!loaded && !failed ? (
          <span
            data-slot="skeleton"
            role="status"
            aria-label={t("common.loading")}
            className={cn(
              "animate-pulse rounded-md bg-muted",
              standalone ? "absolute inset-0" : "inline-block size-5"
            )}
          />
        ) : null}
        {failed ? (
          <span
            role="img"
            aria-label={t("common.couldNotLoadPreview")}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground"
          >
            <ImageOffIcon className="size-4" />
            {alt}
          </span>
        ) : (
          <img
            {...props}
            ref={(image) => {
              if (image?.complete && image.naturalWidth) setLoaded(true)
            }}
            data-media-image
            src={src}
            alt={alt}
            loading="lazy"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn(
              "max-h-96 max-w-full rounded-lg object-contain",
              standalone && "my-3",
              !loaded && "invisible absolute",
              className
            )}
          />
        )}
      </span>
    </ImageViewer>
  )
}
