import type { ComponentType, ReactNode } from "react"
import { MessageSquareQuoteIcon, QuoteIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ExpandableText } from "@/features/workspace/expandable-text"
import { useT } from "@/hooks/use-t"
import { cn } from "@/lib/utils"

/**
 * 资源卡片与详情弹窗的统一规格
 *
 * 助手页是这套形式的基准：`size-8` 头像 + 标题（右侧一个徽标槽）+ 两行描述；
 * 详情弹窗是 `size-16` 头像 + 标题行（标题 / 右侧 meta / 关闭）+ 动作行 +
 * 可展开描述 + 若干「图标 + 小节标题 + 内容块」。
 *
 * 快捷指令、MCP、技能、产物、知识与助手共用这几个组件，头像尺寸、行数、
 * 间距、小节标题的字号都只有这一处定义，页面之间不会再各写一套
 */
export function ResourceCard({
  avatar,
  title,
  badges,
  description,
  onOpen,
}: {
  avatar: ReactNode
  title: string
  badges?: ReactNode
  description?: string | null
  onOpen: () => void
}) {
  return (
    <Card
      size="sm"
      role="button"
      tabIndex={0}
      className="cursor-pointer py-4 text-left transition-colors hover:bg-muted/40"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          onOpen()
        }
      }}
    >
      <CardHeader className="gap-3">
        <div className="flex items-start gap-3">
          {avatar}
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 truncate text-base">
              <span className="min-w-0 truncate">{title}</span>
              {badges}
            </CardTitle>
            {description ? (
              <CardDescription className="mt-1 line-clamp-2 leading-5">
                {description}
              </CardDescription>
            ) : null}
          </div>
        </div>
      </CardHeader>
    </Card>
  )
}

export function ResourceDetailDialog({
  detail,
  onClose,
  children,
}: {
  /** null 表示弹窗已关闭：保留挂载是为了播放关闭动画 */
  detail: {
    avatar: ReactNode
    title: string
    meta?: ReactNode
    actions: ReactNode
    /** 不传表示这类资源没有描述，弹窗里不占位 */
    description?: string
  } | null
  onClose: () => void
  children?: ReactNode
}) {
  const t = useT()

  return (
    <Dialog
      open={detail != null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/50 supports-backdrop-filter:backdrop-blur-sm"
        className="flex max-h-[calc(100dvh-3rem)] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-xl"
      >
        {detail ? (
          <>
            {/* 标题与操作固定在顶部：描述、小节、OAuth 再长也只让下方内容滚动 */}
            <DialogHeader className="shrink-0 gap-4 p-6">
              <div className="flex items-start gap-4">
                {detail.avatar}
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <DialogTitle className="min-w-0 flex-1 truncate text-lg font-semibold">
                      {detail.title}
                    </DialogTitle>
                    {detail.meta ? (
                      <p className="shrink-0 text-sm text-muted-foreground">
                        {detail.meta}
                      </p>
                    ) : null}
                    <DialogClose
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="shrink-0"
                        />
                      }
                    >
                      <XIcon />
                      <span className="sr-only">{t("common.close")}</span>
                    </DialogClose>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.actions}
                  </div>
                </div>
              </div>
            </DialogHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-6 pb-6">
              <DialogDescription className="sr-only">
                {detail.description || t("common.noDescription")}
              </DialogDescription>
              {detail.description != null ? (
                <ExpandableText
                  text={detail.description}
                  emptyLabel={t("common.noDescription")}
                />
              ) : null}
              {children}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/** 详情弹窗里的小节：图标 + 小节标题 + 内容 */
export function ResourceSection({
  icon: Icon,
  label,
  badge,
  children,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  badge?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label={label}>
      <h3 className="flex items-center gap-2 text-sm font-medium text-foreground [&_svg]:size-4 [&_svg]:text-muted-foreground">
        <Icon />
        {label}
        {badge}
      </h3>
      {children}
    </section>
  )
}

/** 小节里的文字块：提示词、正文、连接信息都用这一种底色与圆角 */
export function ResourcePanel({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl bg-foreground/4 p-4 wrap-anywhere",
        className
      )}
    >
      {children}
    </div>
  )
}

/** 「让助手帮你」这类快捷用法：点一条就带着这句话开始 */
export function ResourceStarters({
  label,
  openings,
  disabled,
  onPick,
}: {
  label: string
  openings: readonly string[]
  disabled?: boolean
  onPick: (opening: string) => void
}) {
  if (openings.length === 0) {
    return null
  }
  return (
    <ResourceSection icon={QuoteIcon} label={label}>
      <div className="flex flex-col gap-2">
        {openings.map((opening) => (
          <Button
            key={opening}
            type="button"
            variant="ghost"
            disabled={disabled}
            className="h-auto w-full justify-between bg-foreground/4 px-4 py-3 text-left font-normal whitespace-normal hover:!bg-foreground/8 hover:text-foreground has-data-[icon=inline-end]:pr-4"
            onClick={() => onPick(opening)}
          >
            <span className="min-w-0 flex-1">{`“${opening}”`}</span>
            <MessageSquareQuoteIcon data-icon="inline-end" />
          </Button>
        ))}
      </div>
    </ResourceSection>
  )
}
