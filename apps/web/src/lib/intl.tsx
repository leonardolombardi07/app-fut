import { defaultLocale } from '@repo/i18n'
import { type ReactNode } from 'react'
import { RawIntlProvider, createIntl, createIntlCache, type IntlShape } from 'react-intl'
import { loadedMessages } from './messages'

/*
 * The app's one `intl`, made once, with two short cuts.
 *
 * react-intl's `formatMessage` does the same work for "Fechar" as for a rich
 * message: with a time zone set it rebuilds the date and time formats, then
 * serializes them into a cache key, on every call: about 17 microseconds a
 * label, where filling in a compiled message takes under one. A long list asks
 * for the same few labels hundreds of times.
 *
 * - A message with no values always comes out the same: kept by id.
 * - A message whose values are plain (text, numbers) is compiled once per id
 *   and only filled in after that.
 *
 * Anything else takes react-intl's own path, which stays the reference: tags
 * and elements in the values, a date or time written inside the message (it
 * needs the time zone's formats), a message that is missing or fails.
 *
 * Its messages grow as code loads: each area arrives with the modules that
 * name its ids (`./messages`), so nothing missing is ever kept.
 */

type FormatMessage = IntlShape['formatMessage']
type Descriptor = Parameters<FormatMessage>[0]
type Values = Parameters<FormatMessage>[1]
type Options = Parameters<FormatMessage>[2]
/** Text, or text with elements in it when the message has tags. */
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
      /* The reference path reports it and falls back, as it always did. */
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

const intl = withShortCuts(
  createIntl(
    { locale: defaultLocale, messages: loadedMessages, timeZone: 'America/Sao_Paulo' },
    createIntlCache(),
  ),
)

/** Wrap the app once: every `useIntl` and `FormattedMessage` reads this. */
export function IntlProvider({ children }: { children: ReactNode }) {
  return <RawIntlProvider value={intl}>{children}</RawIntlProvider>
}
