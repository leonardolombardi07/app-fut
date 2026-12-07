import { Markdown } from '@tiptap/markdown'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import {
  Bold,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Strikethrough,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Popover } from '@/components/ui/popover'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import './description-editor.css'

/*
 * A pelada's or a championship's description written as it will look
 * (architecture.md 23 "Markdown"). The toolbar offers the app's reduced
 * Markdown: bold, italic, strike-through, lists, quotes and links. What is
 * kept is the Markdown underneath, so the page shows it with the same
 * renderer as everything else. This file is the editor's whole weight: it
 * loads only when an organizer opens it.
 */

const safeLink = /^(?:https?:\/\/|mailto:)/i

/*
 * Headings, code blocks and rules have no button, but stay in the schema:
 * write-ups imported or written before have them, and opening one must not
 * lose them (the renderer shows a heading as a bold line, the others as text).
 * Underline has no Markdown, so it is off.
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

/** One mark or block the toolbar toggles. */
type Tool = {
  label: string
  icon: LucideIcon
  run: (editor: Editor) => void
  testId: string
}

function ToolButton({
  label,
  icon: Icon,
  pressed,
  testId,
  onPress,
}: {
  label: string
  icon: LucideIcon
  pressed: boolean
  testId: string
  onPress: () => void
}) {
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
        className={cn(
          'inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-text hover:bg-surface-muted',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
          pressed && 'bg-surface-muted text-action',
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
    </Tooltip>
  )
}

/** The link of the selection: typed in a small card, kept only for web and e-mail addresses. */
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
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          data-testid="description-tool-link"
          onMouseDown={(event) => {
            event.preventDefault()
          }}
          className={cn(
            'inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-text hover:bg-surface-muted',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
            pressed && 'bg-surface-muted text-action',
          )}
        >
          <LinkIcon aria-hidden="true" className="size-4" />
        </button>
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

/**
 * A rich editor whose value is Markdown. `onChange` gets the source after
 * every edit, `onBlur` when the text loses focus: where the caller saves.
 */
export function DescriptionEditor({
  initial,
  label,
  placeholder,
  onChange,
  onBlur,
}: {
  /** The Markdown it opens with. */
  initial: string
  /** Names the text box. */
  label: string
  /** Shown while it is empty: what this description is for. */
  placeholder: string
  onChange: (markdown: string) => void
  onBlur: () => void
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
        'data-testid': 'description-input',
        class:
          'description-editor flex min-h-40 flex-col gap-2 px-4 py-3 text-base text-text outline-none [&_a]:font-semibold [&_a]:text-action [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-text-muted [&_code]:rounded-sm [&_code]:bg-surface-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-sm [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_h4]:font-semibold [&_h5]:font-semibold [&_h6]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5',
      },
    },
    onUpdate: ({ editor: changed }) => {
      onChange(changed.getMarkdown())
    },
    onBlur: () => {
      onBlur()
    },
  })

  /* Only what the toolbar shows, so typing re-renders the buttons and nothing else. */
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current === null
        ? undefined
        : {
            bold: current.isActive('bold'),
            italic: current.isActive('italic'),
            strike: current.isActive('strike'),
            bulletList: current.isActive('bulletList'),
            orderedList: current.isActive('orderedList'),
            blockquote: current.isActive('blockquote'),
            link: current.isActive('link'),
          },
  })

  const tools: (Tool & { key: keyof NonNullable<typeof state> })[] = [
    {
      key: 'bold',
      label: intl.formatMessage({ id: 'markdown.bold' }),
      icon: Bold,
      run: (current) => current.chain().focus().toggleBold().run(),
      testId: 'description-tool-bold',
    },
    {
      key: 'italic',
      label: intl.formatMessage({ id: 'markdown.italic' }),
      icon: Italic,
      run: (current) => current.chain().focus().toggleItalic().run(),
      testId: 'description-tool-italic',
    },
    {
      key: 'strike',
      label: intl.formatMessage({ id: 'session.about.strike' }),
      icon: Strikethrough,
      run: (current) => current.chain().focus().toggleStrike().run(),
      testId: 'description-tool-strike',
    },
    {
      key: 'bulletList',
      label: intl.formatMessage({ id: 'markdown.list' }),
      icon: List,
      run: (current) => current.chain().focus().toggleBulletList().run(),
      testId: 'description-tool-list',
    },
    {
      key: 'orderedList',
      label: intl.formatMessage({ id: 'session.about.numbered' }),
      icon: ListOrdered,
      run: (current) => current.chain().focus().toggleOrderedList().run(),
      testId: 'description-tool-numbered',
    },
    {
      key: 'blockquote',
      label: intl.formatMessage({ id: 'session.about.quote' }),
      icon: Quote,
      run: (current) => current.chain().focus().toggleBlockquote().run(),
      testId: 'description-tool-quote',
    },
  ]

  return (
    <div className="rounded-xl border border-border focus-within:border-action">
      <div
        role="toolbar"
        aria-label={intl.formatMessage({ id: 'markdown.tools' })}
        className="flex flex-wrap items-center border-b border-border p-1"
      >
        {tools.map((tool) => (
          <ToolButton
            key={tool.key}
            label={tool.label}
            icon={tool.icon}
            testId={tool.testId}
            pressed={state?.[tool.key] ?? false}
            onPress={() => {
              if (editor) tool.run(editor)
            }}
          />
        ))}
        {editor ? <LinkTool editor={editor} pressed={state?.link ?? false} /> : null}
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}
