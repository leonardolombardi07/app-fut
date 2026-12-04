import { countryCodes, CountryCode } from '@repo/domain'
import { useMemo } from 'react'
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

/** Every country by its name in the reader's language, Brazil first. */
export function useCountryOptions(): readonly { code: CountryCode; name: string }[] {
  const intl = useIntl()
  return useMemo(
    () =>
      countryCodes
        .map((value) => {
          const code = CountryCode.parse(value)
          return { code, name: intl.formatDisplayName(code, { type: 'region' }) ?? code }
        })
        .sort(
          (a, b) =>
            Number(b.code === 'BR') - Number(a.code === 'BR') ||
            a.name.localeCompare(b.name, intl.locale),
        ),
    [intl],
  )
}
