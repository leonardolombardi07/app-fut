import { Markdown as MarkdownSource, maxMarkdownLength, markdownHeadingLevels } from '@repo/domain'
import { Markdown } from '@tiptap/markdown'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import { useBlocker } from '@tanstack/react-router'
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Maximize2,
  Quote,
  SeparatorHorizontal,
  Strikethrough,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Popover } from '@/components/ui/popover'
import { lazySheet, Sheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import './description-editor.css'

/*
 * What is kept is the Markdown underneath (architecture.md 23 "Markdown"), so
 * the page shows it with the same renderer as everything else. This file is
 * the editor's whole weight: it loads only when an organizer opens it.
 */

const safeLink = /^(?:https?:\/\/|mailto:)/i

/* Opened from here only, so its code waits for the intent to open it. */
const fullScreen = lazySheet(() =>
  import('@/components/ui/markdown-full-screen').then((module) => module.MarkdownFullScreen),
)
const FullScreen = fullScreen.Sheet

/*
 * Every heading level and code blocks stay in the schema though only two
 * levels have a button: write-ups imported or written before have them, and
 * opening one must not lose them (the renderer shows them as a title, a
 * subtitle or text). Underline has no Markdown, so it is off.
 */
function extensionsFor(placeholder: string) {
  return [
    StarterKit.configure({
      underline: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https',
        isAllowedUri: (url) => safeLink.test(url),
      },
    }),
    Placeholder.configure({ placeholder }),
    Markdown,
  ]
}

/* What the renderer draws (lib/markdown-render.tsx), drawn the same so writing looks like the page. */
const contentClass = cn(
  'description-editor flex flex-col gap-2 px-4 py-3 text-base text-text outline-none',
  '[&_a]:font-semibold [&_a]:text-action [&_a]:underline',
  '[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-text-muted',
  '[&_code]:rounded-sm [&_code]:bg-surface-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-sm',
  '[&_h1]:pt-1 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:pt-1 [&_h2]:text-lg [&_h2]:font-semibold',
  '[&_h3]:font-semibold [&_h4]:font-semibold [&_h5]:font-semibold [&_h6]:font-semibold',
  '[&_hr]:my-1 [&_hr]:border-border [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5',
  /* The same measure as the page: long lines are hard to read while writing too. */
  '[&>*]:max-w-prose',
)

const toolClass = cn(
  'inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-text hover:bg-surface-muted',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
)

function ToolButton({
  label,
  icon: Icon,
  pressed,
  testId,
  onPress,
  ...intent
}: {
  label: string
  icon: LucideIcon
  /** Left out for a button that does something rather than mark the text. */
  pressed?: boolean
  testId: string
  onPress: () => void
} & Partial<typeof fullScreen.intent>) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        data-testid={testId}
        /* Keeps the editor's selection: a toolbar press must not take the focus away from the text. */
        onMouseDown={(event) => {
          event.preventDefault()
        }}
        onClick={onPress}
        className={cn(toolClass, pressed === true && 'bg-surface-muted text-action')}
        {...intent}
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
    </Tooltip>
  )
}

/** Kept only for web and e-mail addresses. */
function LinkTool({ editor, pressed }: { editor: Editor; pressed: boolean }) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const label = intl.formatMessage({ id: 'markdown.link' })
  const withProtocol = /^[a-z]+:/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`
  const valid = url.trim() !== '' && safeLink.test(withProtocol)

  function apply(): void {
    if (!valid) return
    editor.chain().focus().extendMarkRange('link').setLink({ href: withProtocol }).run()
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const current: unknown = editor.getAttributes('link').href
          setUrl(typeof current === 'string' ? current : '')
        }
        setOpen(next)
      }}
      align="start"
      title={label}
      className="w-80"
      trigger={
        <IconButton
          label={label}
          aria-pressed={pressed}
          data-testid="description-tool-link"
          onMouseDown={(event) => {
            event.preventDefault()
          }}
          className={cn(toolClass, 'active:scale-100', pressed && 'bg-surface-muted text-action')}
        >
          <LinkIcon aria-hidden="true" className="size-4" />
        </IconButton>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          apply()
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'session.about.linkUrl' })}
          type="url"
          inputMode="url"
          autoComplete="url"
          value={url}
          placeholder="https://"
          data-testid="description-link-url"
          onChange={(event) => {
            setUrl(event.target.value)
          }}
        />
        <div className="flex justify-end gap-2">
          {pressed ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                editor.chain().focus().extendMarkRange('link').unsetLink().run()
                setOpen(false)
              }}
            >
              {intl.formatMessage({ id: 'session.about.unlink' })}
            </Button>
          ) : null}
          <Button type="submit" size="sm" disabled={!valid} data-testid="description-link-apply">
            {intl.formatMessage({ id: 'session.about.linkApply' })}
          </Button>
        </div>
      </form>
    </Popover>
  )
}

/** The toolbar and the text, the same in the card and in full screen. */
function Writer({
  initial,
  label,
  placeholder,
  fill = false,
  onReady,
  onChange,
  onFullScreen,
}: {
  initial: string
  label: string
  placeholder: string
  /** Takes all the height it is given. */
  fill?: boolean
  /** The text as the editor writes it back, before any change: what "changed" is measured from. */
  onReady: (markdown: string) => void
  onChange: (markdown: string) => void
  onFullScreen?: () => void
}) {
  const intl = useIntl()
  const editor = useEditor({
    extensions: extensionsFor(placeholder),
    content: initial,
    contentType: 'markdown',
    /* Signed-in pages render in the browser; this keeps it safe should one render on the server. */
    immediatelyRender: false,
    autofocus: 'end',
    editorProps: {
      attributes: {
        'aria-label': label,
        'aria-multiline': 'true',
        role: 'textbox',
        'data-testid': fill ? 'description-full-input' : 'description-input',
        class: cn(contentClass, fill ? 'min-h-full md:px-6' : 'min-h-40'),
      },
    },
    onCreate: ({ editor: created }) => {
      onReady(created.getMarkdown())
    },
    onUpdate: ({ editor: changed }) => {
      onChange(changed.getMarkdown())
    },
  })

  /* Only what the toolbar shows, so typing re-renders the buttons and nothing else. */
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current === null
        ? undefined
        : {
            heading2: current.isActive('heading', { level: 2 }),
            heading3: current.isActive('heading', { level: 3 }),
            bold: current.isActive('bold'),
            italic: current.isActive('italic'),
            strike: current.isActive('strike'),
            bulletList: current.isActive('bulletList'),
            orderedList: current.isActive('orderedList'),
            blockquote: current.isActive('blockquote'),
            link: current.isActive('link'),
          },
  })

  type Mark = keyof NonNullable<typeof state>
  const tools: { key: Mark; label: string; icon: LucideIcon; run: (current: Editor) => void }[] = [
    ...markdownHeadingLevels.map((level) => ({
      key: level === 2 ? ('heading2' as const) : ('heading3' as const),
      label: intl.formatMessage({ id: level === 2 ? 'markdown.heading' : 'markdown.subheading' }),
      icon: level === 2 ? Heading2 : Heading3,
      run: (current: Editor) => current.chain().focus().toggleHeading({ level }).run(),
    })),
    {
      key: 'bold',
      label: intl.formatMessage({ id: 'markdown.bold' }),
      icon: Bold,
      run: (current) => current.chain().focus().toggleBold().run(),
    },
    {
      key: 'italic',
      label: intl.formatMessage({ id: 'markdown.italic' }),
      icon: Italic,
      run: (current) => current.chain().focus().toggleItalic().run(),
    },
    {
      key: 'strike',
      label: intl.formatMessage({ id: 'markdown.strike' }),
      icon: Strikethrough,
      run: (current) => current.chain().focus().toggleStrike().run(),
    },
    {
      key: 'bulletList',
      label: intl.formatMessage({ id: 'markdown.list' }),
      icon: List,
      run: (current) => current.chain().focus().toggleBulletList().run(),
    },
    {
      key: 'orderedList',
      label: intl.formatMessage({ id: 'markdown.numbered' }),
      icon: ListOrdered,
      run: (current) => current.chain().focus().toggleOrderedList().run(),
    },
    {
      key: 'blockquote',
      label: intl.formatMessage({ id: 'markdown.quote' }),
      icon: Quote,
      run: (current) => current.chain().focus().toggleBlockquote().run(),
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
        className="flex shrink-0 items-center border-b border-border"
      >
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto p-1">
          {tools.map((tool) => (
            <ToolButton
              key={tool.key}
              label={tool.label}
              icon={tool.icon}
              testId={`description-tool-${tool.key}`}
              pressed={state?.[tool.key] ?? false}
              onPress={() => {
                if (editor) tool.run(editor)
              }}
            />
          ))}
          {editor ? <LinkTool editor={editor} pressed={state?.link ?? false} /> : null}
          <ToolButton
            label={intl.formatMessage({ id: 'markdown.divider' })}
            icon={SeparatorHorizontal}
            testId="description-tool-divider"
            onPress={() => {
              editor?.chain().focus().setHorizontalRule().run()
            }}
          />
        </div>
        {onFullScreen === undefined ? null : (
          <span className="flex shrink-0 border-l border-border p-1">
            <ToolButton
              label={intl.formatMessage({ id: 'markdown.fullScreen' })}
              icon={Maximize2}
              testId="description-full-open"
              onPress={onFullScreen}
              {...fullScreen.intent}
            />
          </span>
        )}
      </div>
      <EditorContent
        editor={editor}
        className={cn(fill ? 'min-h-0 flex-1 overflow-y-auto' : 'description-editor-box')}
      />
    </div>
  )
}

/**
 * Written in as a draft and kept only by "Salvar", after the API has said so:
 * a deliberate exception to live management edits (architecture.md 19).
 * "Descartar" and leaving the screen drop the draft, the second after asking.
 */
export function DescriptionEditor({
  initial,
  label,
  placeholder,
  testId,
  onSave,
  onDone,
}: {
  initial: string
  label: string
  placeholder: string
  testId: string
  /** `null` takes the text away. Resolves to whether the API kept it. */
  onSave: (description: MarkdownSource | null) => Promise<boolean>
  /** Back to reading: after a save, or a discard. */
  onDone: () => void
}) {
  const intl = useIntl()
  const [draft, setDraft] = useState(initial)
  /* Measured from the editor's own first writing, which may differ from what is stored. */
  const [baseline, setBaseline] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [full, setFull] = useState(false)
  /* Discarding a changed text asks first, like leaving the screen with it. */
  const [asking, setAsking] = useState(false)
  /* The card's editor starts again from the draft after full screen, where the text went on. */
  const [round, setRound] = useState(0)
  const trimmed = draft.trim()
  const tooLong = trimmed.length > maxMarkdownLength
  const dirty = baseline !== undefined && trimmed !== baseline.trim()

  const blocker = useBlocker({
    /* Only leaving the screen: a search or an opened panel stay on it. */
    shouldBlockFn: ({ current, next }) => dirty && current.pathname !== next.pathname,
    enableBeforeUnload: dirty,
    withResolver: true,
  })

  function ready(markdown: string): void {
    if (baseline !== undefined) return
    setBaseline(markdown)
    setDraft(markdown)
  }

  async function save(): Promise<void> {
    if (tooLong || saving) return
    if (!dirty) {
      onDone()
      return
    }
    let description: MarkdownSource | null = null
    if (trimmed !== '') {
      const parsed = MarkdownSource.safeParse(trimmed)
      if (!parsed.success) return
      description = parsed.data
    }
    setSaving(true)
    const kept = await onSave(description)
    /* Refused: the draft stays, with the failure reported at the top. */
    if (!kept) {
      setSaving(false)
      return
    }
    onDone()
  }

  const left = maxMarkdownLength - trimmed.length
  const status: ReactNode = tooLong ? (
    <p className="mr-auto text-sm text-danger" role="alert">
      <FormattedMessage id="session.about.tooLong" values={{ max: maxMarkdownLength }} />
    </p>
  ) : left <= maxMarkdownLength / 10 ? (
    <p className="mr-auto text-sm text-text-muted tabular-nums" aria-live="polite">
      <FormattedMessage id="markdown.left" values={{ count: left }} />
    </p>
  ) : null

  /*
   * Inside whichever surface is in front (the card or full screen), so it
   * opens as that dialog's child and Escape closes it first.
   */
  const confirm = (
    <Sheet
      open={asking || blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (open) return
        setAsking(false)
        blocker.reset?.()
      }}
      title={intl.formatMessage({
        id: asking ? 'session.about.discard.title' : 'session.about.leave.title',
      })}
      description={intl.formatMessage({
        id: asking ? 'session.about.discard.description' : 'session.about.leave.description',
      })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId={`${testId}-leave`}
      footer={
        /* Stacked on a phone, the way back last, nearest the thumb; side by side from there. */
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="danger"
            data-testid={`${testId}-leave-confirm`}
            onClick={() => {
              if (asking) {
                setAsking(false)
                setFull(false)
                onDone()
                return
              }
              blocker.proceed?.()
            }}
          >
            {asking ? (
              <FormattedMessage id="session.about.discard.confirm" />
            ) : (
              <FormattedMessage id="session.about.leave.confirm" />
            )}
          </Button>
          <Button
            variant="secondary"
            data-testid={`${testId}-leave-stay`}
            onClick={() => {
              setAsking(false)
              blocker.reset?.()
            }}
          >
            <FormattedMessage id="session.about.leave.stay" />
          </Button>
        </div>
      }
    />
  )

  function actions(where: 'card' | 'full'): ReactNode {
    return (
      <>
        {status}
        <Button
          variant="secondary"
          size="sm"
          disabled={saving}
          data-testid={`${testId}-${where === 'full' ? 'full-' : ''}discard`}
          onClick={() => {
            if (dirty) setAsking(true)
            else onDone()
          }}
        >
          <FormattedMessage id="session.about.discard" />
        </Button>
        <Button
          size="sm"
          disabled={tooLong}
          pending={saving}
          data-testid={`${testId}-${where === 'full' ? 'full-' : ''}save`}
          onClick={() => {
            void save()
          }}
        >
          <FormattedMessage id="session.about.save" />
        </Button>
        {(where === 'full') === full ? confirm : null}
      </>
    )
  }

  return (
    <>
      <div className="rounded-xl border border-border focus-within:border-action">
        <Writer
          key={round}
          initial={draft}
          label={label}
          placeholder={placeholder}
          onReady={ready}
          onChange={setDraft}
          onFullScreen={() => {
            setFull(true)
          }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">{actions('card')}</div>
      <FullScreen
        open={full}
        onOpenChange={(open) => {
          setFull(open)
          if (!open) setRound(round + 1)
        }}
        title={label}
        source={draft}
        testId={`${testId}-full`}
        write={
          <Writer
            initial={draft}
            label={label}
            placeholder={placeholder}
            fill
            onReady={ready}
            onChange={setDraft}
          />
        }
        footer={actions('full')}
      />
    </>
  )
}
