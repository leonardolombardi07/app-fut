import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUp, Hash } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'

/*
 * One text column to read, with the sections listed beside it where the
 * window is wide and above it otherwise. Calm base register throughout: it
 * speaks of trust and minors. Each section has an address of its own
 * (`/privacidade#menores`), so a sentence can be linked to.
 */

/** A paragraph, or a list of items. */
type Block = { kind: 'text'; id: MessageKey } | { kind: 'list'; ids: MessageKey[] }

type Part = {
  /** The section's anchor: Portuguese, as it is part of the address. */
  anchor: string
  title: MessageKey
  blocks: Block[]
}

const parts: Part[] = [
  { anchor: 'quem-cuida', title: 'privacy.who.title', blocks: [] },
  {
    anchor: 'o-que-guardamos',
    title: 'privacy.what.title',
    blocks: [
      { kind: 'text', id: 'privacy.what.signIn.title' },
      {
        kind: 'list',
        ids: [
          'privacy.what.signIn.1',
          'privacy.what.signIn.2',
          'privacy.what.signIn.3',
          'privacy.what.signIn.4',
        ],
      },
      { kind: 'text', id: 'privacy.what.group.title' },
      { kind: 'text', id: 'privacy.what.group.body' },
      {
        kind: 'list',
        ids: [
          'privacy.what.group.1',
          'privacy.what.group.2',
          'privacy.what.group.3',
          'privacy.what.group.4',
          'privacy.what.group.5',
        ],
      },
      { kind: 'text', id: 'privacy.what.yours.title' },
      { kind: 'list', ids: ['privacy.what.yours.1', 'privacy.what.yours.2'] },
      { kind: 'text', id: 'privacy.what.tech.title' },
      { kind: 'list', ids: ['privacy.what.tech.1', 'privacy.what.tech.2'] },
    ],
  },
  {
    anchor: 'perfil-criado-por-outros',
    title: 'privacy.added.title',
    blocks: [
      { kind: 'text', id: 'privacy.added.1' },
      { kind: 'text', id: 'privacy.added.2' },
      { kind: 'text', id: 'privacy.added.3' },
    ],
  },
  {
    anchor: 'para-que',
    title: 'privacy.why.title',
    blocks: [
      { kind: 'text', id: 'privacy.why.body' },
      { kind: 'list', ids: ['privacy.why.1', 'privacy.why.2', 'privacy.why.3'] },
      { kind: 'text', id: 'privacy.why.4' },
    ],
  },
  {
    anchor: 'quem-ve',
    title: 'privacy.see.title',
    blocks: [
      {
        kind: 'list',
        ids: ['privacy.see.1', 'privacy.see.2', 'privacy.see.3', 'privacy.see.4', 'privacy.see.5'],
      },
      { kind: 'text', id: 'privacy.see.6' },
    ],
  },
  {
    anchor: 'menores',
    title: 'privacy.minors.title',
    blocks: [
      { kind: 'text', id: 'privacy.minors.1' },
      { kind: 'text', id: 'privacy.minors.2' },
      { kind: 'text', id: 'privacy.minors.3' },
    ],
  },
  {
    anchor: 'onde',
    title: 'privacy.where.title',
    blocks: [
      { kind: 'text', id: 'privacy.where.body' },
      {
        kind: 'list',
        ids: [
          'privacy.where.1',
          'privacy.where.2',
          'privacy.where.3',
          'privacy.where.4',
          'privacy.where.5',
        ],
      },
      { kind: 'text', id: 'privacy.where.transfer' },
    ],
  },
  {
    anchor: 'quanto-tempo',
    title: 'privacy.keep.title',
    blocks: [
      {
        kind: 'list',
        ids: [
          'privacy.keep.1',
          'privacy.keep.2',
          'privacy.keep.3',
          'privacy.keep.4',
          'privacy.keep.5',
          'privacy.keep.6',
        ],
      },
    ],
  },
  {
    anchor: 'cookies',
    title: 'privacy.cookies.title',
    blocks: [
      { kind: 'text', id: 'privacy.cookies.1' },
      { kind: 'text', id: 'privacy.cookies.2' },
      { kind: 'text', id: 'privacy.cookies.3' },
    ],
  },
  {
    anchor: 'seus-direitos',
    title: 'privacy.rights.title',
    blocks: [
      { kind: 'text', id: 'privacy.rights.body' },
      {
        kind: 'list',
        ids: [
          'privacy.rights.1',
          'privacy.rights.2',
          'privacy.rights.3',
          'privacy.rights.4',
          'privacy.rights.5',
          'privacy.rights.6',
          'privacy.rights.7',
        ],
      },
      { kind: 'text', id: 'privacy.rights.how' },
      { kind: 'text', id: 'privacy.rights.app' },
      { kind: 'text', id: 'privacy.rights.anpd' },
    ],
  },
  {
    anchor: 'assistentes',
    title: 'privacy.agents.title',
    blocks: [{ kind: 'text', id: 'privacy.agents.body' }],
  },
  {
    anchor: 'mudancas',
    title: 'privacy.changes.title',
    blocks: [{ kind: 'text', id: 'privacy.changes.body' }],
  },
]

const summary: MessageKey[] = [
  'privacy.summary.1',
  'privacy.summary.2',
  'privacy.summary.3',
  'privacy.summary.4',
  'privacy.summary.5',
  'privacy.summary.6',
]

/** Sub-headings inside a section are bold lines, not headings of the page. */
const subheadings = new Set<MessageKey>([
  'privacy.what.signIn.title',
  'privacy.what.group.title',
  'privacy.what.yours.title',
  'privacy.what.tech.title',
])

const rich = {
  b: (chunks: ReactNode[]) => <strong className="font-semibold text-text">{chunks}</strong>,
}

const listClass = 'flex list-disc flex-col gap-2 pl-5 marker:text-text-muted'

function Rich({ id }: { id: MessageKey }) {
  return <FormattedMessage id={id} values={rich} />
}

function Body({ blocks }: { blocks: Block[] }) {
  return blocks.map((block) => {
    if (block.kind === 'list') {
      return (
        <ul key={block.ids.join()} className={listClass}>
          {block.ids.map((id) => (
            <li key={id}>
              <Rich id={id} />
            </li>
          ))}
        </ul>
      )
    }
    if (subheadings.has(block.id)) {
      return (
        <h3 key={block.id} className="pt-2 font-semibold text-text">
          <FormattedMessage id={block.id} />
        </h3>
      )
    }
    return (
      <p key={block.id}>
        <Rich id={block.id} />
      </p>
    )
  })
}

/** Who answers for the data: still placeholders, drawn so they cannot pass for the real thing. */
function Controller() {
  return (
    <>
      <p>
        <FormattedMessage id="privacy.who.body" />
      </p>
      <dl className="grid grid-cols-1 gap-3 rounded-2xl border border-border p-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1">
          <dt className="text-sm text-text-muted">
            <FormattedMessage id="privacy.who.controller" />
          </dt>
          <dd className="font-semibold break-words" data-testid="privacy-controller">
            <FormattedMessage id="privacy.controller.name" />
          </dd>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <dt className="text-sm text-text-muted">
            <FormattedMessage id="privacy.who.contact" />
          </dt>
          <dd className="font-semibold break-words" data-testid="privacy-contact">
            <FormattedMessage id="privacy.controller.email" />
          </dd>
        </div>
      </dl>
      <p>
        <FormattedMessage id="privacy.who.groups" />
      </p>
    </>
  )
}

function Section({ part }: { part: Part }) {
  const intl = useIntl()
  const headingId = `${part.anchor}-titulo`
  return (
    <section
      id={part.anchor}
      aria-labelledby={headingId}
      className="flex scroll-mt-6 flex-col gap-3"
      data-testid={`privacy-${part.anchor}`}
    >
      <h2 id={headingId} className="group flex items-start gap-2 text-2xl font-semibold text-text">
        <span className="min-w-0">
          <FormattedMessage id={part.title} />
        </span>
        {/* The section's own address, to copy or share. */}
        <a
          href={`#${part.anchor}`}
          aria-label={intl.formatMessage({ id: 'privacy.anchor' })}
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-text-muted opacity-60 group-hover:opacity-100 hover:bg-surface-muted hover:text-text focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-action"
        >
          <Hash aria-hidden="true" className="size-4" />
        </a>
      </h2>
      {part.anchor === 'quem-cuida' ? <Controller /> : <Body blocks={part.blocks} />}
    </section>
  )
}

function Contents({ className }: { className?: string }) {
  return (
    <nav aria-labelledby="privacidade-indice" className={className}>
      <h2
        id="privacidade-indice"
        className="text-sm font-semibold tracking-wide text-text-muted uppercase"
      >
        <FormattedMessage id="privacy.contents" />
      </h2>
      <ol className="mt-3 flex flex-col">
        {parts.map((part) => (
          <li key={part.anchor}>
            <a
              href={`#${part.anchor}`}
              className="flex min-h-11 items-center rounded-lg px-2 text-sm text-text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-action lg:min-h-9"
            >
              <FormattedMessage id={part.title} />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** Signed out, `/app` sends to sign-in; signed in, into the app. One link serves both. */
function ToApp({ className }: { className?: string }) {
  return (
    <Link
      to="/app"
      data-testid="privacy-to-app"
      className={cn(buttonClass({ variant: 'ghost', size: 'sm' }), 'gap-2', className)}
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      <FormattedMessage id="privacy.back" />
    </Link>
  )
}

export function Policy() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 md:py-12" id="topo">
      <ToApp className="-ml-3" />
      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-4 lg:gap-12">
        <aside className="hidden lg:block">
          <Contents className="sticky top-8" />
        </aside>
        <main
          className="flex max-w-prose min-w-0 flex-col gap-10 leading-relaxed lg:col-span-3"
          data-testid="privacy"
        >
          <header className="flex flex-col gap-3">
            <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id="privacy.kicker" />
            </p>
            <h1 className="font-display text-5xl leading-none uppercase md:text-6xl">
              <FormattedMessage id="privacy.title" />
            </h1>
            <p className="text-sm text-text-muted" data-testid="privacy-updated">
              <FormattedMessage id="privacy.updated" />
            </p>
          </header>
          <section
            aria-labelledby="resumo-titulo"
            className="flex flex-col gap-3 rounded-2xl bg-surface-muted p-5 md:p-6"
          >
            <h2 id="resumo-titulo" className="text-lg font-semibold">
              <FormattedMessage id="privacy.summary.title" />
            </h2>
            <ul className={listClass}>
              {summary.map((id) => (
                <li key={id}>
                  <FormattedMessage id={id} />
                </li>
              ))}
            </ul>
          </section>
          <Contents className="lg:hidden" />
          {parts.map((part) => (
            <Section key={part.anchor} part={part} />
          ))}
          <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-6">
            <ToApp />
            <a href="#topo" className={cn(buttonClass({ variant: 'ghost', size: 'sm' }), 'gap-2')}>
              <ArrowUp aria-hidden="true" className="size-4" />
              <FormattedMessage id="privacy.toTop" />
            </a>
          </footer>
        </main>
      </div>
    </div>
  )
}
