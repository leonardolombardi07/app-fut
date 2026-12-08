import { markdownHeadingLevels, type MarkdownHeadingLevel } from '@repo/domain'
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link,
  List,
  ListOrdered,
  Maximize2,
  Quote,
  SeparatorHorizontal,
  Strikethrough,
  type LucideIcon,
} from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { Button } from './button'
import { control, FieldHelp } from './field'
import { IconButton } from './icon-button'
import { MarkdownText } from './markdown'
import { lazySheet } from './sheet'
import { TabPanel, Tabs } from './tabs'

type Mode = 'write' | 'preview'

type Format =
  | { kind: 'wrap'; mark: string }
  | { kind: 'line'; prefix: string }
  | { kind: 'numbered' }
  | { kind: 'heading'; level: MarkdownHeadingLevel }
  | { kind: 'link' }
  | { kind: 'divider' }

/* Shown only once asked for, so its code waits for the intent to open it. */
const fullScreen = lazySheet(() =>
  import('./markdown-full-screen').then((module) => module.MarkdownFullScreen),
)
const FullScreen = fullScreen.Sheet

const headingIcons: Record<MarkdownHeadingLevel, LucideIcon> = { 2: Heading2, 3: Heading3 }

/** Writes Markdown (architecture.md 23 "Markdown"), inline or with the whole screen. */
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
  /** A counter shows near the end. */
  maxLength: number
  placeholder?: string
  /** For what people must read first. The syntax help sits behind the label's "?". */
  hint?: string
  error?: string
  rows?: number
  testId?: string
}) {
  const intl = useIntl()
  const id = useId()
  const [mode, setMode] = useState<Mode>('write')
  const [full, setFull] = useState(false)
  const left = maxLength - value.length
  const message = error ?? hint
  const counter =
    left <= maxLength / 10 ? (
      <span
        aria-live="polite"
        className={cn(
          'ml-auto shrink-0 tabular-nums',
          left <= 0 ? 'text-danger' : 'text-text-muted',
        )}
      >
        {intl.formatMessage({ id: 'markdown.left' }, { count: left })}
      </span>
    ) : null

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
            <Writer
              id={id}
              labelledBy={`${id}-label`}
              describedBy={message === undefined ? undefined : `${id}-message`}
              invalid={error !== undefined}
              value={value}
              onValueChange={onValueChange}
              maxLength={maxLength}
              placeholder={placeholder}
              rows={rows}
              testId={testId}
              onFullScreen={{
                intent: fullScreen.intent,
                open: () => {
                  setFull(true)
                },
              }}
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
        {counter}
      </div>
      <FullScreen
        open={full}
        onOpenChange={setFull}
        title={label}
        source={value}
        {...(testId === undefined ? {} : { testId: `${testId}-full` })}
        write={
          <Writer
            id={`${id}-full`}
            label={label}
            describedBy={message === undefined ? undefined : `${id}-full-message`}
            invalid={error !== undefined}
            value={value}
            onValueChange={onValueChange}
            maxLength={maxLength}
            placeholder={placeholder}
            fill
            testId={testId === undefined ? undefined : `${testId}-full`}
          />
        }
        footer={
          <>
            {message === undefined ? null : (
              <p
                id={`${id}-full-message`}
                className={cn(
                  'mr-auto text-sm',
                  error === undefined ? 'text-text-muted' : 'text-danger',
                )}
              >
                {message}
              </p>
            )}
            <span className="text-sm">{counter}</span>
            <Button
              size="sm"
              data-testid={testId === undefined ? undefined : `${testId}-full-done`}
              onClick={() => {
                setFull(false)
              }}
            >
              {intl.formatMessage({ id: 'markdown.fullScreen.done' })}
            </Button>
          </>
        }
      />
    </div>
  )
}

/** The toolbar and the text area, the same inline and in full screen. */
function Writer({
  id,
  label,
  labelledBy,
  describedBy,
  invalid,
  value,
  onValueChange,
  maxLength,
  placeholder,
  rows = 4,
  fill = false,
  testId,
  onFullScreen,
}: {
  id: string
  /** Named by a label of its own, or by this when there is none. */
  label?: string
  labelledBy?: string
  describedBy: string | undefined
  invalid: boolean
  value: string
  onValueChange: (value: string) => void
  maxLength: number
  placeholder: string | undefined
  rows?: number
  /** Takes all the height it is given. */
  fill?: boolean
  testId: string | undefined
  onFullScreen?: { intent: typeof fullScreen.intent; open: () => void }
}) {
  const intl = useIntl()
  const area = useRef<HTMLTextAreaElement>(null)

  function write(next: string, caret: [number, number]): void {
    const field = area.current
    onValueChange(next.slice(0, maxLength))
    if (field) restore(field, caret)
  }

  function apply(format: Format): void {
    const field = area.current
    if (!field) return
    const { selectionStart: start, selectionEnd: end } = field
    const chosen = value.slice(start, end)
    const sample = chosen === '' ? intl.formatMessage({ id: 'markdown.sample' }) : chosen
    const lineStart = value.lastIndexOf('\n', start - 1) + 1
    const lines = value.slice(lineStart, end).split('\n')
    const before = value.slice(0, lineStart)
    const after = value.slice(end)
    switch (format.kind) {
      case 'wrap': {
        const inserted = `${format.mark}${sample}${format.mark}`
        const from = start + format.mark.length
        write(value.slice(0, start) + inserted + value.slice(end), [from, from + sample.length])
        return
      }
      case 'line': {
        const inserted = lines.map((line) => `${format.prefix}${line}`).join('\n')
        const at = lineStart + inserted.length
        write(before + inserted + after, [at, at])
        return
      }
      case 'numbered': {
        const inserted = lines.map((line, index) => `${String(index + 1)}. ${line}`).join('\n')
        const at = lineStart + inserted.length
        write(before + inserted + after, [at, at])
        return
      }
      case 'heading': {
        /* The same level again takes it off; another level replaces it. */
        const marks = '#'.repeat(format.level)
        const inserted = lines
          .map((line) => {
            const bare = line.replace(/^#{1,6}\s+/, '')
            return line.startsWith(`${marks} `) ? bare : `${marks} ${bare}`
          })
          .join('\n')
        const at = lineStart + inserted.length
        write(before + inserted + after, [at, at])
        return
      }
      case 'link': {
        const url = 'https://'
        const inserted = `[${sample}](${url})`
        const urlAt = start + sample.length + 3
        write(value.slice(0, start) + inserted + value.slice(end), [urlAt, urlAt + url.length])
        return
      }
      case 'divider': {
        /* Blank lines around it: `---` right under a line of text makes that line a heading. */
        const head = value.slice(0, start)
        const gap = head === '' || head.endsWith('\n\n') ? '' : head.endsWith('\n') ? '\n' : '\n\n'
        const inserted = `${gap}---\n\n`
        const at = start + inserted.length
        write(head + inserted + value.slice(end), [at, at])
        return
      }
    }
  }

  const tools: { key: string; label: string; icon: LucideIcon; format: Format }[] = [
    ...markdownHeadingLevels.map((level) => ({
      key: `heading-${String(level)}`,
      label: intl.formatMessage({ id: level === 2 ? 'markdown.heading' : 'markdown.subheading' }),
      icon: headingIcons[level],
      format: { kind: 'heading', level } satisfies Format,
    })),
    {
      key: 'bold',
      label: intl.formatMessage({ id: 'markdown.bold' }),
      icon: Bold,
      format: { kind: 'wrap', mark: '**' },
    },
    {
      key: 'italic',
      label: intl.formatMessage({ id: 'markdown.italic' }),
      icon: Italic,
      format: { kind: 'wrap', mark: '_' },
    },
    {
      key: 'strike',
      label: intl.formatMessage({ id: 'markdown.strike' }),
      icon: Strikethrough,
      format: { kind: 'wrap', mark: '~~' },
    },
    {
      key: 'list',
      label: intl.formatMessage({ id: 'markdown.list' }),
      icon: List,
      format: { kind: 'line', prefix: '- ' },
    },
    {
      key: 'numbered',
      label: intl.formatMessage({ id: 'markdown.numbered' }),
      icon: ListOrdered,
      format: { kind: 'numbered' },
    },
    {
      key: 'quote',
      label: intl.formatMessage({ id: 'markdown.quote' }),
      icon: Quote,
      format: { kind: 'line', prefix: '> ' },
    },
    {
      key: 'link',
      label: intl.formatMessage({ id: 'markdown.link' }),
      icon: Link,
      format: { kind: 'link' },
    },
    {
      key: 'divider',
      label: intl.formatMessage({ id: 'markdown.divider' }),
      icon: SeparatorHorizontal,
      format: { kind: 'divider' },
    },
  ]

  return (
    <div className={cn('flex flex-col', fill && 'min-h-0 flex-1')}>
      {/*
        The marks scroll sideways on a phone, padded so focus rings are not cut;
        full screen stays pinned at the end, always in reach.
      */}
      <div
        role="toolbar"
        aria-label={intl.formatMessage({ id: 'markdown.tools' })}
        aria-controls={id}
        className="flex shrink-0 items-center border-b border-border"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto p-1">
          {tools.map((tool) => (
            <IconButton
              key={tool.key}
              label={tool.label}
              className="size-10 rounded-lg"
              data-testid={testId === undefined ? undefined : `${testId}-tool-${tool.key}`}
              /* Keeps the text's selection: a toolbar press must not take the focus away. */
              onMouseDown={(event) => {
                event.preventDefault()
              }}
              onClick={() => {
                apply(tool.format)
              }}
            >
              <tool.icon aria-hidden="true" className="size-4" />
            </IconButton>
          ))}
        </div>
        {onFullScreen === undefined ? null : (
          <span className="flex shrink-0 border-l border-border p-1">
            <IconButton
              label={intl.formatMessage({ id: 'markdown.fullScreen' })}
              className="size-10 rounded-lg"
              data-testid={testId === undefined ? undefined : `${testId}-full-open`}
              {...onFullScreen.intent}
              onClick={onFullScreen.open}
            >
              <Maximize2 aria-hidden="true" className="size-4" />
            </IconButton>
          </span>
        )}
      </div>
      <textarea
        ref={area}
        id={id}
        aria-label={labelledBy === undefined ? label : undefined}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        value={value}
        maxLength={maxLength}
        rows={fill ? undefined : rows}
        placeholder={placeholder}
        data-testid={testId === undefined ? undefined : `${testId}-input`}
        onChange={(event) => {
          onValueChange(event.target.value)
        }}
        className={cn(
          control,
          'rounded-t-none border-0 py-3',
          fill ? 'min-h-0 flex-1 resize-none rounded-none px-5 md:px-6' : 'min-h-28 resize-y',
        )}
      />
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
