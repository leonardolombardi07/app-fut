import { useIntl } from 'react-intl'

/** The zones a group or a championship is offered, Brazil's first. */
export const timeZones = [
  'America/Sao_Paulo',
  'America/Bahia',
  'America/Fortaleza',
  'America/Recife',
  'America/Belem',
  'America/Noronha',
  'America/Cuiaba',
  'America/Campo_Grande',
  'America/Manaus',
  'America/Porto_Velho',
  'America/Boa_Vista',
  'America/Rio_Branco',
] as const

function isOffered(zone: string): zone is (typeof timeZones)[number] {
  return timeZones.some((offered) => offered === zone)
}

/** A zone named by its city, accents and all ("São Paulo"); one never offered, by the last part of its name. */
export function useZoneName(): (zone: string) => string {
  const intl = useIntl()
  return (zone) => {
    if (isOffered(zone)) return intl.formatMessage({ id: `timeZone.${zone}` })
    return (zone.split('/').at(-1) ?? zone).replaceAll('_', ' ')
  }
}

/** The offered zones, and the one already set if it is another (set through the API, say). */
export function useZoneOptions(current: string): { value: string; label: string }[] {
  const nameOf = useZoneName()
  const zones: readonly string[] = timeZones
  return (zones.includes(current) ? zones : [current, ...zones]).map((zone) => ({
    value: zone,
    label: nameOf(zone),
  }))
}
