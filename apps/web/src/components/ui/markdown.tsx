import { lazy, Suspense, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'

/*
 * The app's one way to show what people wrote in Markdown (architecture.md,
 * section 23). Raw HTML never renders, links keep only safe protocols, and
 * anything outside the reduced syntax is shown as its plain text.
 *
 * The parser loads on demand, the first time something written is shown: it
 * weighs more than most screens. Until it arrives the text holds its place,
 * unseen, so nothing below it moves twice.
 */
const RenderMarkdown = lazy(() =>
  import('@/lib/markdown-render').then((module) => ({ default: module.RenderMarkdown })),
)

/** Shows Markdown someone wrote: a description, a comment. Never renders HTML. */
export function MarkdownText({
  source,
  size = 'base',
  tone = 'default',
  className,
  ...props
}: {
  /** The Markdown source, as stored. */
  source: string
  size?: 'sm' | 'base'
  /** `muted` for a description under a title. */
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
