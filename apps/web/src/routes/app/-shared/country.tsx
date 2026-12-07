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

/** First when the browser says nothing of its own. */
const homeCountry = CountryCode.parse('BR')

/**
 * The first country the browser's languages name ("es-419" is a region, not a
 * country). Read once. Never asks for the device's location.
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

/** The server knows no browser: it renders Brazil and the page corrects it. */
function useOwnCountry(): CountryCode {
  return useSyncExternalStore(noSubscription, browserCountry, () => undefined) ?? homeCountry
}

export function useCountryOptions(): readonly { code: CountryCode; name: string }[] {
  const intl = useIntl()
  const own = useOwnCountry()
  return useMemo(() => {
    /* Then Brazil, where most groups play. */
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
