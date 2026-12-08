import { type ReactNode } from 'react'
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

/*
 * The parser behind `MarkdownText` (architecture.md 23), in a file
 * of its own so it loads only where something written is shown: it is the
 * largest library the app has, and most screens never need it.
 */

/** Images, tables and code blocks fall back to their text; a divider is a rule. */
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
  'hr',
]

const safeProtocol = /^(?:https?:|mailto:)/i

/** Only web and e-mail links; anything else (javascript:, data:, a relative path) is dropped. */
function urlTransform(url: string): string {
  const safe = defaultUrlTransform(url)
  return safeProtocol.test(safe) ? safe : ''
}

/*
 * A heading someone wrote is a larger or a bold line, not a heading of the
 * page: the text sits inside a card that has its own title, and the page's
 * outline is the app's, not the writer's. Two sizes, the levels the editors
 * offer (`markdownHeadingLevels`): a title, and a subtitle for anything deeper.
 */
function Title({ children }: { children?: ReactNode }) {
  return <p className="pt-1 text-lg font-semibold text-text">{children}</p>
}

function Subtitle({ children }: { children?: ReactNode }) {
  return <p className="font-semibold text-text">{children}</p>
}

/* Each element takes only what it needs: the parser's own `node` never reaches the page. */
const components: Components = {
  h1: Title,
  h2: Title,
  h3: Subtitle,
  h4: Subtitle,
  h5: Subtitle,
  h6: Subtitle,
  hr: () => <hr className="my-1 border-border" />,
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

export function RenderMarkdown({ source }: { source: string }) {
  return (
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
  )
}
