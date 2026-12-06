import { countryCodes, CountryCode } from '@repo/domain'
import { useMemo, useSyncExternalStore } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

/*
 * Every flag as its own file, fetched only when shown: inlined, the set would
 * add about a megabyte to the bundle. Flag emoji are not used because Windows
 * does not draw them.
 */
const flagUrls = import.meta.glob<string>('/node_modules/country-flag-icons/3x2/*.svg', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})

function flagUrl(code: CountryCode): string | undefined {
  return flagUrls[`/node_modules/country-flag-icons/3x2/${code}.svg`]
}

/** A country's flag. Decorative: the code or name is beside it. */
export function Flag({ code, className }: { code: CountryCode; className?: string }) {
  const url = flagUrl(code)
  if (url === undefined) return null
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      width={18}
      height={12}
      loading="lazy"
      decoding="async"
      className={cn('h-3 w-4.5 shrink-0 rounded-xs object-cover', className)}
    />
  )
}

/** Where the app is made for: first when the browser says nothing of its own. */
const homeCountry = CountryCode.parse('BR')

/**
 * The country the browser's languages name, the first that names one
 * ("pt-PT" is Portugal; "es-419" is a region, not a country, and "en" names
 * none). Read once: it does not change while the page is open. Never asks
 * for the device's location.
 */
let browserCountryRead: { country: CountryCode | undefined } | undefined
function browserCountry(): CountryCode | undefined {
  if (browserCountryRead === undefined) {
    const tags = navigator.languages.length > 0 ? navigator.languages : [navigator.language]
    let country: CountryCode | undefined
    for (const tag of tags) {
      let region: string | undefined
      try {
        region = new Intl.Locale(tag).region
      } catch {
        /* A tag the browser itself got wrong: skip it. */
        continue
      }
      const parsed = CountryCode.safeParse(region)
      if (parsed.success) {
        country = parsed.data
        break
      }
    }
    browserCountryRead = { country }
  }
  return browserCountryRead.country
}

function noSubscription(): () => void {
  return () => undefined
}

/**
 * The reader's own country, from the browser's languages, else Brazil. The
 * server knows no browser: it renders Brazil and the page corrects it.
 */
function useOwnCountry(): CountryCode {
  return useSyncExternalStore(noSubscription, browserCountry, () => undefined) ?? homeCountry
}

/** Every country by its name in the reader's language, the reader's own first. */
export function useCountryOptions(): readonly { code: CountryCode; name: string }[] {
  const intl = useIntl()
  const own = useOwnCountry()
  return useMemo(() => {
    /* The reader's own country first, then Brazil, where most groups play. */
    function rank(code: CountryCode): number {
      return code === own ? 2 : code === homeCountry ? 1 : 0
    }
    return countryCodes
      .map((value) => {
        const code = CountryCode.parse(value)
        return { code, name: intl.formatDisplayName(code, { type: 'region' }) ?? code }
      })
      .sort((a, b) => rank(b.code) - rank(a.code) || a.name.localeCompare(b.name, intl.locale))
  }, [intl, own])
}
