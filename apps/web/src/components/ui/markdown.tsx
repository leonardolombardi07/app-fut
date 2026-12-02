import { type ComponentProps, type ReactNode } from 'react'
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/cn'

/*
 * The app's one way to show what people wrote in Markdown (architecture.md,
 * section 23). Raw HTML never renders, links keep only safe protocols, and
 * anything outside the reduced syntax is shown as its plain text.
 */

/** What renders. Images, tables and code blocks fall back to their text. */
const allowedElements = [
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'br',
  'strong',
  'em',
  'del',
  'a',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
]

const safeProtocol = /^(?:https?:|mailto:)/i

/** Only web and e-mail links; anything else (javascript:, data:, a relative path) is dropped. */
function urlTransform(url: string): string {
  const safe = defaultUrlTransform(url)
  return safeProtocol.test(safe) ? safe : ''
}

/*
 * A heading someone wrote is a bold line, not a heading of the page: the text
 * sits inside a card that has its own title, and the page's outline is the
 * app's, not the writer's.
 */
function Heading({ children }: { children?: ReactNode }) {
  return <p className="font-semibold text-text">{children}</p>
}

/* Each element takes only what it needs: the parser's own `node` never reaches the page. */
const components: Components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
  a: ({ href, children }) =>
    href === undefined || href === '' ? (
      <span>{children}</span>
    ) : (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        className="font-semibold text-action underline underline-offset-2"
      >
        {children}
      </a>
    ),
  ul: ({ children }) => <ul className="list-disc pl-5">{children}</ul>,
  ol: ({ children, start }) => (
    <ol className="list-decimal pl-5" start={start}>
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-border pl-3 text-text-muted">{children}</blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded-sm bg-surface-muted px-1 font-mono text-sm">{children}</code>
  ),
}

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
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        allowedElements={allowedElements}
        unwrapDisallowed
        skipHtml
        urlTransform={urlTransform}
        components={components}
      >
        {source}
      </ReactMarkdown>
    </div>
  )
}
