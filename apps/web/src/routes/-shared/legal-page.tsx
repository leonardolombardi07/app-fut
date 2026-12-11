import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUp, Hash } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'

/*
 * The layout of the legal pages (`/privacidade`, `/termos`): one text column
 * to read, with the sections listed beside it where the window is wide and
 * above it otherwise. Calm base register throughout: they speak of trust,
 * money and minors. Each section has an address of its own
 * (`/privacidade#menores`), so a sentence can be linked to. Each page names
 * its own message ids and passes them in, so this module names only the
 * shared `legal.*` area and neither page loads the other's text.
 */

/** A paragraph, a list of items, who answers for the app, or a link to the other legal page. */
export type LegalBlock =
  | { kind: 'text'; id: MessageKey }
  | { kind: 'list'; ids: MessageKey[] }
  | { kind: 'provider' }
  | { kind: 'link'; to: '/privacidade' | '/termos'; id: MessageKey; testId: string }

export type LegalPart = {
  /** The section's anchor: Portuguese, as it is part of the address. */
  anchor: string
  title: MessageKey
  blocks: LegalBlock[]
}

const rich = {
  b: (chunks: ReactNode[]) => <strong className="font-semibold text-text">{chunks}</strong>,
}

const listClass = 'flex list-disc flex-col gap-2 pl-5 marker:text-text-muted'

function Rich({ id }: { id: MessageKey }) {
  return <FormattedMessage id={id} values={rich} />
}

/** Who answers for the app: still placeholders, drawn so they cannot pass for the real thing. */
function Provider({ testId }: { testId: string }) {
  return (
    <dl className="grid grid-cols-1 gap-3 rounded-2xl border border-border p-4 sm:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-sm text-text-muted">
          <FormattedMessage id="legal.provider.label" />
        </dt>
        <dd className="font-semibold break-words" data-testid={`${testId}-provider`}>
          <FormattedMessage id="legal.provider.name" />
        </dd>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-sm text-text-muted">
          <FormattedMessage id="legal.provider.contactLabel" />
        </dt>
        <dd className="font-semibold break-words" data-testid={`${testId}-contact`}>
          <FormattedMessage id="legal.provider.email" />
        </dd>
      </div>
    </dl>
  )
}

function Body({ blocks, testId }: { blocks: LegalBlock[]; testId: string }) {
  return blocks.map((block) => {
    switch (block.kind) {
      case 'list':
        return (
          <ul key={block.ids.join()} className={listClass}>
            {block.ids.map((id) => (
              <li key={id}>
                <Rich id={id} />
              </li>
            ))}
          </ul>
        )
      case 'provider':
        return <Provider key="provider" testId={testId} />
      case 'link':
        return (
          <Link
            key={block.id}
            to={block.to}
            data-testid={block.testId}
            className="flex min-h-11 items-center self-start text-text underline underline-offset-4 hover:text-text-muted"
          >
            <FormattedMessage id={block.id} />
          </Link>
        )
      case 'text':
        return (
          <p key={block.id}>
            <Rich id={block.id} />
          </p>
        )
    }
  })
}

function Section({ part, testId }: { part: LegalPart; testId: string }) {
  const intl = useIntl()
  const headingId = `${part.anchor}-titulo`
  return (
    <section
      id={part.anchor}
      aria-labelledby={headingId}
      className="flex scroll-mt-6 flex-col gap-3"
      data-testid={`${testId}-${part.anchor}`}
    >
      <h2 id={headingId} className="group flex items-start gap-2 text-2xl font-semibold text-text">
        <span className="min-w-0">
          <FormattedMessage id={part.title} />
        </span>
        {/* The section's own address, to copy or share. */}
        <a
          href={`#${part.anchor}`}
          aria-label={intl.formatMessage({ id: 'legal.anchor' })}
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-text-muted opacity-60 group-hover:opacity-100 hover:bg-surface-muted hover:text-text focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-action"
        >
          <Hash aria-hidden="true" className="size-4" />
        </a>
      </h2>
      <Body blocks={part.blocks} testId={testId} />
    </section>
  )
}

function Contents({
  parts,
  labelId,
  className,
}: {
  parts: LegalPart[]
  labelId: string
  className?: string
}) {
  return (
    <nav aria-labelledby={labelId} className={className}>
      <h2 id={labelId} className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="legal.contents" />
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
function ToApp({ testId, className }: { testId: string; className?: string }) {
  return (
    <Link
      to="/app"
      data-testid={`${testId}-to-app`}
      className={cn(buttonClass({ variant: 'ghost', size: 'sm' }), 'gap-2', className)}
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      <FormattedMessage id="legal.back" />
    </Link>
  )
}

export function LegalPage({
  testId,
  kickerId,
  titleId,
  updatedId,
  summaryTitleId,
  summary,
  parts,
}: {
  /** Prefixes every test id of the page: `privacy`, `terms`. */
  testId: string
  kickerId: MessageKey
  titleId: MessageKey
  /** The day of the last change, shown under the title. */
  updatedId: MessageKey
  summaryTitleId: MessageKey
  summary: MessageKey[]
  parts: LegalPart[]
}) {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 md:py-12" id="topo">
      <ToApp testId={testId} className="-ml-3" />
      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-4 lg:gap-12">
        <aside className="hidden lg:block">
          <Contents parts={parts} labelId="indice-lateral" className="sticky top-8" />
        </aside>
        <main
          className="flex max-w-prose min-w-0 flex-col gap-10 leading-relaxed lg:col-span-3"
          data-testid={testId}
        >
          <header className="flex flex-col gap-3">
            <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id={kickerId} />
            </p>
            <h1 className="font-display text-5xl leading-none uppercase md:text-6xl">
              <FormattedMessage id={titleId} />
            </h1>
            <p className="text-sm text-text-muted" data-testid={`${testId}-updated`}>
              <FormattedMessage id={updatedId} />
            </p>
          </header>
          <section
            aria-labelledby="resumo-titulo"
            className="flex flex-col gap-3 rounded-2xl bg-surface-muted p-5 md:p-6"
          >
            <h2 id="resumo-titulo" className="text-lg font-semibold">
              <FormattedMessage id={summaryTitleId} />
            </h2>
            <ul className={listClass}>
              {summary.map((id) => (
                <li key={id}>
                  <FormattedMessage id={id} />
                </li>
              ))}
            </ul>
          </section>
          <Contents parts={parts} labelId="indice" className="lg:hidden" />
          {parts.map((part) => (
            <Section key={part.anchor} part={part} testId={testId} />
          ))}
          <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-6">
            <ToApp testId={testId} />
            <a href="#topo" className={cn(buttonClass({ variant: 'ghost', size: 'sm' }), 'gap-2')}>
              <ArrowUp aria-hidden="true" className="size-4" />
              <FormattedMessage id="legal.toTop" />
            </a>
          </footer>
        </main>
      </div>
    </div>
  )
}
