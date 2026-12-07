import { Bold, Italic, Link, List } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { control, FieldHelp } from './field'
import { IconButton } from './icon-button'
import { MarkdownText } from './markdown'
import { TabPanel, Tabs } from './tabs'

type Mode = 'write' | 'preview'

/** How a toolbar button changes the selection. */
type Format = { kind: 'wrap'; mark: string } | { kind: 'line'; prefix: string } | { kind: 'link' }

/**
 * Writes Markdown (architecture.md 23 "Markdown"): a text area with a few
 * formatting buttons, and a preview of exactly what will show. Plain text is
 * always fine; the syntax is a help, never a requirement.
 */
export function MarkdownEditor({
  label,
  value,
  onValueChange,
  maxLength,
  placeholder,
  hint,
  error,
  rows = 4,
  testId,
}: {
  label: string
  value: string
  onValueChange: (value: string) => void
  /** The most characters it accepts; a counter shows near the end. */
  maxLength: number
  placeholder?: string
  /**
   * Shown under the field, for what people must read first. The syntax help
   * sits behind the label's "?".
   */
  hint?: string
  error?: string
  rows?: number
  testId?: string
}) {
  const intl = useIntl()
  const id = useId()
  const area = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<Mode>('write')
  const left = maxLength - value.length

  function apply(format: Format): void {
    const field = area.current
    if (!field) return
    const { selectionStart: start, selectionEnd: end } = field
    const chosen = value.slice(start, end)
    let inserted: string
    let caret: [number, number]
    switch (format.kind) {
      case 'wrap': {
        const text = chosen === '' ? intl.formatMessage({ id: 'markdown.sample' }) : chosen
        inserted = `${format.mark}${text}${format.mark}`
        caret = [start + format.mark.length, start + format.mark.length + text.length]
        break
      }
      case 'line': {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1
        const lines = value.slice(lineStart, end).split('\n')
        inserted = lines.map((line) => `${format.prefix}${line}`).join('\n')
        const next = value.slice(0, lineStart) + inserted + value.slice(end)
        onValueChange(next.slice(0, maxLength))
        restore(field, [lineStart + inserted.length, lineStart + inserted.length])
        return
      }
      case 'link': {
        const text = chosen === '' ? intl.formatMessage({ id: 'markdown.sample' }) : chosen
        const url = 'https://'
        inserted = `[${text}](${url})`
        const urlAt = start + text.length + 3
        caret = [urlAt, urlAt + url.length]
        break
      }
    }
    onValueChange((value.slice(0, start) + inserted + value.slice(end)).slice(0, maxLength))
    restore(field, caret)
  }

  const tools: { label: string; icon: ReactNode; format: Format }[] = [
    {
      label: intl.formatMessage({ id: 'markdown.bold' }),
      icon: <Bold aria-hidden="true" className="size-4" />,
      format: { kind: 'wrap', mark: '**' },
    },
    {
      label: intl.formatMessage({ id: 'markdown.italic' }),
      icon: <Italic aria-hidden="true" className="size-4" />,
      format: { kind: 'wrap', mark: '_' },
    },
    {
      label: intl.formatMessage({ id: 'markdown.list' }),
      icon: <List aria-hidden="true" className="size-4" />,
      format: { kind: 'line', prefix: '- ' },
    },
    {
      label: intl.formatMessage({ id: 'markdown.link' }),
      icon: <Link aria-hidden="true" className="size-4" />,
      format: { kind: 'link' },
    },
  ]

  const message = error ?? hint

  return (
    <div className="flex flex-col gap-1.5" data-testid={testId}>
      <div className="flex items-center gap-1">
        <span id={`${id}-label`} className="text-sm font-semibold">
          {label}
        </span>
        <FieldHelp label={label} help={intl.formatMessage({ id: 'markdown.help' })} />
      </div>
      <div
        className={cn('rounded-xl border border-border', error !== undefined && 'border-danger')}
      >
        <Tabs
          label={label}
          value={mode}
          onValueChange={setMode}
          items={[
            {
              value: 'write',
              label: intl.formatMessage({ id: 'markdown.write' }),
              ...(testId === undefined ? {} : { testId: `${testId}-write` }),
            },
            {
              value: 'preview',
              label: intl.formatMessage({ id: 'markdown.preview' }),
              ...(testId === undefined ? {} : { testId: `${testId}-preview` }),
            },
          ]}
        >
          <TabPanel value="write" className="pt-0">
            <div
              role="toolbar"
              aria-label={intl.formatMessage({ id: 'markdown.tools' })}
              aria-controls={id}
              className="flex items-center gap-1 border-b border-border px-1"
            >
              {tools.map((tool) => (
                <IconButton
                  key={tool.label}
                  label={tool.label}
                  className="size-10"
                  onClick={() => {
                    apply(tool.format)
                  }}
                >
                  {tool.icon}
                </IconButton>
              ))}
            </div>
            <textarea
              ref={area}
              id={id}
              aria-labelledby={`${id}-label`}
              aria-describedby={message === undefined ? undefined : `${id}-message`}
              aria-invalid={error !== undefined || undefined}
              value={value}
              maxLength={maxLength}
              rows={rows}
              placeholder={placeholder}
              data-testid={testId === undefined ? undefined : `${testId}-input`}
              onChange={(event) => {
                onValueChange(event.target.value)
              }}
              className={cn(control, 'min-h-28 resize-y rounded-t-none border-0 py-3')}
            />
          </TabPanel>
          <TabPanel value="preview" className="min-h-28 px-4 pb-3">
            {value.trim() === '' ? (
              <p className="text-sm text-text-muted">
                {intl.formatMessage({ id: 'markdown.nothing' })}
              </p>
            ) : (
              <MarkdownText source={value} />
            )}
          </TabPanel>
        </Tabs>
      </div>
      <div className="flex items-start justify-between gap-3 text-sm">
        {message === undefined ? null : (
          <p
            id={`${id}-message`}
            className={error === undefined ? 'text-text-muted' : 'text-danger'}
          >
            {message}
          </p>
        )}
        {left <= maxLength / 10 ? (
          <span
            aria-live="polite"
            className={cn(
              'ml-auto shrink-0 tabular-nums',
              left <= 0 ? 'text-danger' : 'text-text-muted',
            )}
          >
            {intl.formatMessage({ id: 'markdown.left' }, { count: left })}
          </span>
        ) : null}
      </div>
    </div>
  )
}

/** Put the selection back after React has written the new value. */
function restore(field: HTMLTextAreaElement, [start, end]: [number, number]): void {
  requestAnimationFrame(() => {
    field.focus()
    field.setSelectionRange(start, end)
  })
}
