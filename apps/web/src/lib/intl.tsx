import { defaultTimeZone } from '@repo/domain'
import { defaultLocale } from '@repo/i18n'
import { type ReactNode } from 'react'
import { RawIntlProvider, createIntl, createIntlCache, type IntlShape } from 'react-intl'
import { loadedMessages } from './messages'

/*
 * The app's one `intl`, with two short cuts. With a time zone set, react-intl's
 * `formatMessage` rebuilds and serializes the date formats on every call (about
 * 17 microseconds a label), and a long list asks for the same labels hundreds
 * of times. So a message with no values is kept by id, and one with plain
 * values is compiled once per id. Anything else (tags or elements, a date or
 * time inside the message, a missing message) takes react-intl's own path.
 *
 * Messages grow as code loads (`./messages`), so nothing missing is ever kept.
 */

type FormatMessage = IntlShape['formatMessage']
type Descriptor = Parameters<FormatMessage>[0]
type Values = Parameters<FormatMessage>[1]
type Options = Parameters<FormatMessage>[2]
type Formatted = string | ReturnType<FormatMessage>
type Compiled = ReturnType<IntlShape['formatters']['getMessageFormat']>
type MessageId = NonNullable<Descriptor['id']>
type PlainValues = NonNullable<Parameters<Compiled['format']>[0]>

/** `FormattedMessage` always passes options, usually with nothing in them. */
function isBare(options: Options): boolean {
  return (
    options === undefined || (options.ignoreTag === undefined && options.formatters === undefined)
  )
}

/**
 * The values when they are text, numbers and dates only: nothing react-intl
 * would have to key or call. Copied, which is what narrows them.
 */
function plainOf(values: NonNullable<Values>): PlainValues | undefined {
  const plain: PlainValues = {}
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'function') return undefined
    if (typeof value === 'object' && value !== null && !(value instanceof Date)) return undefined
    plain[key] = value
  }
  return plain
}

/** A date or a time inside the message itself, as in `{at, time, short}`. */
const datedArgument = /\{\s*\w+\s*,\s*(?:date|time)\b/

/**
 * Kept with the message it came from: a message edited while developing is
 * added again under the same id, and then it is made again.
 */
type Kept<Value> = { source: unknown; value: Value }

function withShortCuts(intl: IntlShape): IntlShape {
  const kept = new Map<string, Kept<Formatted>>()
  /** `null`: this message always takes react-intl's own path. */
  const compiled = new Map<string, Kept<Compiled | null>>()

  function compile(id: MessageId): Compiled | null {
    const message: unknown = intl.messages[id]
    /* Not loaded (a bug, reported by react-intl): asked again next time. */
    if (message === undefined) return null
    const known = compiled.get(id)
    if (known?.source === message) return known.value
    const made =
      typeof message === 'string' && !datedArgument.test(message)
        ? intl.formatters.getMessageFormat(message, intl.locale, intl.formats, {
            formatters: intl.formatters,
          })
        : null
    compiled.set(id, { source: message, value: made })
    return made
  }

  function fill(id: MessageId, values: PlainValues): string | undefined {
    try {
      const formatted = compile(id)?.format(values)
      return typeof formatted === 'string' ? formatted : undefined
    } catch {
      /* React-intl's own path reports it and falls back. */
      return undefined
    }
  }

  function formatMessage(descriptor: Descriptor, values?: Values, options?: Options): Formatted {
    const { id } = descriptor
    if (!isBare(options)) return intl.formatMessage(descriptor, values, options)
    if (values === undefined) {
      const message: unknown = intl.messages[id]
      const known = kept.get(id)
      if (known !== undefined && known.source === message) return known.value
      const formatted = intl.formatMessage(descriptor, values, options)
      if (message !== undefined) kept.set(id, { source: message, value: formatted })
      return formatted
    }
    const plain = plainOf(values)
    const filled = plain === undefined ? undefined : fill(id, plain)
    return filled ?? intl.formatMessage(descriptor, values, options)
  }
  /*
   * `formatMessage` is overloaded on what the values hold (text, or elements),
   * which an implementation cannot restate; it returns exactly what the
   * original would have.
   */
  const fast = formatMessage as FormatMessage
  return { ...intl, formatMessage: fast, $t: fast }
}

const cache = createIntlCache()

/**
 * One `intl` per time zone, kept for good: a group's pages show its times on
 * its own clock (`Group.timeZone`), and the same zone must be the same object
 * so nothing that reads it renders again for nothing.
 */
const byZone = new Map<string, IntlShape>()

export function intlIn(timeZone: string): IntlShape {
  const known = byZone.get(timeZone)
  if (known) return known
  const made = withShortCuts(
    createIntl({ locale: defaultLocale, messages: loadedMessages, timeZone }, cache),
  )
  byZone.set(timeZone, made)
  return made
}

/** Wrap the app once: every `useIntl` and `FormattedMessage` reads this. */
export function IntlProvider({ children }: { children: ReactNode }) {
  return <RawIntlProvider value={intlIn(defaultTimeZone)}>{children}</RawIntlProvider>
}

/** What is inside shows its dates and times on a group's clock (`groupTimeZone`). */
export function ClockProvider({ timeZone, children }: { timeZone: string; children: ReactNode }) {
  return <RawIntlProvider value={intlIn(timeZone)}>{children}</RawIntlProvider>
}
