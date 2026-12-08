import { plainTextOf, type Markdown } from '@repo/domain'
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
 * In full a long write-up is as tall as a screen or more, and the cards under
 * it in its column would drop out of sight. Counted on the text, so no
 * measuring is needed: its characters, or its lines for a list of short ones.
 */
const foldedFrom = 480
const foldedFromLines = 16
const lineBreak = '\n'

/** Fetched when an organizer is about to open it and never before. */
const editorCode = onDemand(() =>
  import('./description-editor').then((module) => module.DescriptionEditor),
)
const DescriptionEditor = editorCode.Component

export type AboutWords = {
  title: string
  /** What the text is for, behind the "?" of those who write it. */
  help: string
  placeholder: string
}

/**
 * Written as a draft and kept by "Salvar" once the API has it, or dropped by
 * "Descartar" (architecture.md 19, the about text). What is always known (a
 * championship's format, places and dates) goes under the text as
 * `children`, the same for everyone. The text keeps a reading measure (about
 * 65 characters a line) whatever its column, so a short one never stretches;
 * a long one folds under "Ver mais".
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
  /** `null` takes the text away. Resolves to whether the API kept it: confirmed first. */
  onSave: (description: Markdown | null) => Promise<boolean>
  words: AboutWords
  /** Also the start of its controls'. */
  testId?: string
  children?: ReactNode
}) {
  const intl = useIntl()
  const bodyId = useId()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)

  function startEditing(): void {
    setEditing(true)
  }

  const header = (
    <div className="flex min-h-11 items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          {words.title}
        </h2>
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
    return (
      <Card className="flex flex-col gap-3" data-testid={testId}>
        {header}
        <Suspense fallback={<div className="min-h-52 rounded-xl border border-border" />}>
          <DescriptionEditor
            initial={description ?? ''}
            label={words.title}
            placeholder={words.placeholder}
            testId={testId}
            onSave={onSave}
            onDone={() => {
              setEditing(false)
            }}
          />
        </Suspense>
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

  const foldable =
    plainTextOf(description).length > foldedFrom ||
    description.split(lineBreak).filter((line) => line.trim() !== '').length > foldedFromLines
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
