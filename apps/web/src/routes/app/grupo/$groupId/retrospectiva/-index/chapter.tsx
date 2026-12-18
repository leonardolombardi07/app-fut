import { type MessageKey } from '@repo/i18n'
import { createContext, use, type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'

/*
 * What every chapter is made of: one idea on one screen, a kicker, one thing
 * said very large, a line about it, then its picture beside or below.
 */

export type ChapterId =
  | 'cover'
  | 'presence'
  | 'results'
  | 'attack'
  | 'goal'
  | 'bestDay'
  | 'bestGame'
  | 'partners'
  | 'rivals'
  | 'positions'
  | 'honours'
  | 'style'
  | 'closing'

/** The ground a chapter stands on: they alternate, so the story never looks like one long page. */
export type Tone = 'stage' | 'raised' | 'volt' | 'pitch'

const toneClass: Record<Tone, string> = {
  stage: 'scanlines bg-stage text-on-stage',
  raised: 'bg-stage-raised text-on-stage',
  volt: 'bg-volt text-on-volt',
  pitch: 'pitch-grass text-on-pitch',
}

/** The address of a chapter's heading inside the page. */
const Heading = createContext('')

export function chapterTitle(id: ChapterId): MessageKey {
  return `retrospective.${id}.title`
}

export function Chapter({
  id,
  tone = 'stage',
  aside,
  children,
}: {
  id: ChapterId
  tone?: Tone
  /** The chapter's picture: below on a narrow frame, beside on a wide one. */
  aside?: ReactNode
  children: ReactNode
}) {
  const heading = `retro-${id}`
  return (
    <section
      data-chapter={id}
      data-tone={tone}
      data-testid={`retro-${id}`}
      aria-labelledby={heading}
      className={cn(
        'retro-chapter flex flex-col justify-center overflow-x-clip px-6 py-10 @3xl/retro:px-16',
        toneClass[tone],
      )}
    >
      <Heading value={heading}>
        <div
          className={cn(
            'mx-auto grid w-full max-w-400 grid-cols-1 items-center gap-8 @4xl/retro:gap-16',
            aside !== undefined && '@4xl/retro:grid-cols-2',
          )}
        >
          <div className="flex min-w-0 flex-col gap-4 @4xl/retro:gap-6">{children}</div>
          {aside === undefined ? null : <div className="min-w-0">{aside}</div>}
        </div>
      </Heading>
    </section>
  )
}

/** A name of several words takes smaller type, so the chapter it heads still fits the screen. */
export function isLongName(name: string): boolean {
  return name.length > 24
}

/** The chapter's heading: small on purpose, since the number is what is read first. */
export function Kicker({ children }: { children: ReactNode }) {
  return (
    <h2
      id={use(Heading)}
      className="retro-rise retro-accent font-teletext text-2xl leading-none tracking-widest uppercase @3xl/retro:text-3xl"
    >
      {children}
    </h2>
  )
}

/** The one thing the chapter says: a number and what it counts, read as one line. */
export function BigNumber({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="retro-zoom flex flex-wrap items-end gap-x-4 gap-y-2 font-stencil uppercase">
      <span className="retro-number retro-accent tabular-nums">{value}</span>
      <span className="min-w-0 pb-1 text-3xl leading-none break-words @3xl/retro:text-5xl">
        {unit}
      </span>
    </p>
  )
}

export function Lead({ children }: { children: ReactNode }) {
  return (
    <p className="retro-rise max-w-prose text-lg leading-snug @3xl/retro:text-2xl">{children}</p>
  )
}

/**
 * Where the figures above put them in the group, one short line each; an
 * empty one is left out, and with none there is nothing.
 */
export function Standing({ lines }: { lines: readonly (string | undefined)[] }) {
  const told = lines.filter((line): line is string => line !== undefined && line !== '')
  if (told.length === 0) return null
  return (
    <ul
      data-testid="retro-standing"
      className="retro-rise flex flex-col gap-1 font-teletext text-xl leading-tight tracking-wider uppercase @3xl/retro:text-2xl"
    >
      {told.map((line) => (
        <li key={line} className="retro-accent">
          {line}
        </li>
      ))}
    </ul>
  )
}

/** `note`: where the value puts them in the group, short; empty for nothing to tell. */
export type Fact = { id: string; label: string; value: string; note?: string }

export function Facts({ facts }: { facts: readonly Fact[] }) {
  if (facts.length === 0) return null
  return (
    <dl className="retro-rise retro-rise-late flex flex-wrap gap-x-10 gap-y-4">
      {facts.map((fact) => (
        <div key={fact.id} className="flex min-w-0 flex-col gap-1">
          <dt className="retro-quiet font-teletext text-lg leading-none tracking-wider uppercase">
            {fact.label}
          </dt>
          <dd className="font-display text-2xl leading-none uppercase @3xl/retro:text-3xl">
            {fact.value}
          </dd>
          {fact.note === undefined || fact.note === '' ? null : (
            <dd className="retro-quiet font-teletext text-base leading-none tracking-wider uppercase">
              {fact.note}
            </dd>
          )}
        </div>
      ))}
    </dl>
  )
}

/** What a chart's two marks mean. The marks are the caller's, so they match it. */
export function Legend({
  items,
}: {
  items: readonly { mark: string; label: MessageKey; values?: Record<string, string> }[]
}) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn('size-3 shrink-0', item.mark)} />
          <FormattedMessage
            id={item.label}
            {...(item.values === undefined ? {} : { values: item.values })}
          />
        </li>
      ))}
    </ul>
  )
}
