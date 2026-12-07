import { Suspense, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { onDemand } from '@/lib/on-demand'

/*
 * The app's one Markdown renderer (architecture.md 23 "Markdown"). The parser
 * weighs more than most screens, so it is fetched beside them, as soon as a
 * screen that can show Markdown loads. Until it arrives the text holds its
 * place, unseen, so nothing below it moves twice.
 */
const markdown = onDemand(() =>
  import('@/lib/markdown-render').then((module) => module.RenderMarkdown),
)
if (typeof window !== 'undefined') markdown.preload()
const RenderMarkdown = markdown.Component

export function MarkdownText({
  source,
  size = 'base',
  tone = 'default',
  className,
  ...props
}: {
  source: string
  size?: 'sm' | 'base'
  tone?: 'default' | 'muted'
  className?: string
} & Pick<ComponentProps<'div'>, 'id'> & { 'data-testid'?: string }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-2 break-words',
        size === 'sm' ? 'text-sm' : 'text-base',
        tone === 'muted' ? 'text-text-muted' : 'text-text',
        className,
      )}
      {...props}
    >
      <Suspense fallback={<p className="invisible whitespace-pre-line">{source}</p>}>
        <RenderMarkdown source={source} />
      </Suspense>
    </div>
  )
}
