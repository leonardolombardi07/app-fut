import { Markdown, maxMarkdownLength, plainTextOf } from '@repo/domain'
import { ChevronDown, Pencil } from 'lucide-react'
import { Suspense, useId, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { MarkdownText } from '@/components/ui/markdown'
import { cn } from '@/lib/cn'
import { onDemand } from '@/lib/on-demand'

/*
 * Past about this many characters a write-up starts folded: in full it is as
 * tall as a screen or more, and the grid row it sits in would leave a gap
 * under the cards beside it. Counted on the text, so no measuring is needed.
 */
const foldedFrom = 480

/** The rich editor's code, fetched when an organizer is about to open it and never before. */
const editorCode = onDemand(() =>
  import('./description-editor').then((module) => module.DescriptionEditor),
)
const DescriptionEditor = editorCode.Component

/** What an about card says about itself: a pelada's, or a championship's. */
export type AboutWords = {
  /** "Sobre a pelada", "Sobre o campeonato". */
  title: string
  /** What the text is for, behind the "?" of those who write it. */
  help: string
  /** Shown in the empty editor. */
  placeholder: string
}

/**
 * What the organizers wrote about a pelada or a championship: the story of
 * how it went, or what to know before it. They write it here, in place, as it
 * will look; it is saved as Markdown when the text loses focus and when they
 * are done, live like every setting, never per keystroke. What is always
 * known about the thing (a championship's format, places and dates) goes
 * under the text as `children`, the same for everyone.
 */
export function AboutCard({
  description,
  editable,
  onSave,
  words,
  testId = 'session-about',
  children,
}: {
  description: Markdown | undefined
  editable: boolean
  /** Stores the text, or takes it away with `null`. */
  onSave: (description: Markdown | null) => void
  words: AboutWords
  /** The card's test id and the start of its controls'. */
  testId?: string
  children?: ReactNode
}) {
  const intl = useIntl()
  const bodyId = useId()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  /* What was last sent, so a blur and "done" right after it do not send it twice. */
  const [sent, setSent] = useState<string>()
  const trimmed = draft.trim()
  const tooLong = trimmed.length > maxMarkdownLength

  function save(): void {
    if (tooLong || trimmed === (sent ?? description ?? '')) return
    setSent(trimmed)
    if (trimmed === '') {
      onSave(null)
      return
    }
    const parsed = Markdown.safeParse(trimmed)
    if (parsed.success) onSave(parsed.data)
  }

  function startEditing(): void {
    setDraft(description ?? '')
    setSent(undefined)
    setEditing(true)
  }

  const header = (
    <div className="flex min-h-11 items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          {words.title}
        </h2>
        {/* What the card is for is an explanation for those who write it, not something to read every time. */}
        {editable ? <FieldHelp label={words.title} help={words.help} /> : null}
      </div>
      {editable && !editing && description !== undefined ? (
        <IconButton
          label={intl.formatMessage({ id: 'session.about.edit' })}
          data-testid={`${testId}-edit`}
          className="-my-2"
          onPointerEnter={editorCode.preload}
          onFocus={editorCode.preload}
          onClick={startEditing}
        >
          <Pencil aria-hidden="true" className="size-5" />
        </IconButton>
      ) : null}
    </div>
  )

  if (editing) {
    const left = maxMarkdownLength - trimmed.length
    return (
      /* Wider while written in, where the grid has the room. */
      <Card className="flex flex-col gap-3 @3xl/hub:col-span-2" data-testid={testId}>
        {header}
        <Suspense fallback={<div className="min-h-52 rounded-xl border border-border" />}>
          <DescriptionEditor
            initial={description ?? ''}
            label={words.title}
            placeholder={words.placeholder}
            onChange={setDraft}
            onBlur={save}
          />
        </Suspense>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {tooLong ? (
            <p className="mr-auto text-sm text-danger" role="alert">
              <FormattedMessage id="session.about.tooLong" values={{ max: maxMarkdownLength }} />
            </p>
          ) : left <= maxMarkdownLength / 10 ? (
            <p className="mr-auto text-sm text-text-muted tabular-nums" aria-live="polite">
              <FormattedMessage id="markdown.left" values={{ count: left }} />
            </p>
          ) : null}
          <Button
            size="sm"
            disabled={tooLong}
            data-testid={`${testId}-done`}
            onClick={() => {
              save()
              setEditing(false)
            }}
          >
            <FormattedMessage id="session.about.done" />
          </Button>
        </div>
        {children}
      </Card>
    )
  }

  if (description === undefined) {
    /* Nothing written and nobody here to write it: only what is always known, if anything. */
    if (!editable && children === undefined) return null
    return (
      <Card className="flex flex-col gap-3" data-testid={testId}>
        {header}
        {editable ? (
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            data-testid={`${testId}-write`}
            onPointerEnter={editorCode.preload}
            onFocus={editorCode.preload}
            onClick={startEditing}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <FormattedMessage id="session.about.write" />
          </Button>
        ) : null}
        {children}
      </Card>
    )
  }

  const foldable = plainTextOf(description).length > foldedFrom
  const folded = foldable && !open
  return (
    <Card className="flex flex-col gap-3" data-testid={testId}>
      {header}
      <MarkdownText
        id={bodyId}
        source={description}
        className={cn('max-w-prose', folded && 'max-h-80 overflow-hidden mask-b-from-60%')}
      />
      {foldable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          data-testid={`${testId}-toggle`}
          className={cn(
            '-mx-2 flex min-h-11 items-center justify-between gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
            /* The card's last row sits in its padding, as its area links do. */
            children === undefined && '-mb-2',
          )}
          onClick={() => {
            setOpen(!open)
          }}
        >
          <FormattedMessage id={open ? 'session.about.less' : 'session.about.more'} />
          <ChevronDown
            aria-hidden="true"
            className={cn('size-5 shrink-0 text-text-muted', open && 'rotate-180')}
          />
        </button>
      ) : null}
      {children}
    </Card>
  )
}
