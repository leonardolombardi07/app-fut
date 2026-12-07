import { Suspense, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { onDemand } from '@/lib/on-demand'

/*
 * The app's one way to show what people wrote in Markdown (architecture.md 23
 * "Markdown"). Raw HTML never renders, links keep only safe protocols, and
 * anything outside the reduced syntax is shown as its plain text.
 *
 * The parser weighs more than most screens, so it is not in their code: it is
 * fetched beside them, as soon as a screen that can show Markdown loads, and
 * parsed off the way of the first render. Should the text be drawn before it
 * arrives, the text holds its place, unseen, so nothing below it moves twice.
 */
const markdown = onDemand(() =>
  import('@/lib/markdown-render').then((module) => module.RenderMarkdown),
)
if (typeof window !== 'undefined') markdown.preload()
const RenderMarkdown = markdown.Component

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
