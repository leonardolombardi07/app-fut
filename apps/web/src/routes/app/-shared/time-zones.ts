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

/** "America/Campo_Grande" read as "Campo Grande". */
export function zoneName(zone: string): string {
  return zone.replace('America/', '').replaceAll('_', ' ')
}

/** The offered zones, and the one already set if it is another (set through the API, say). */
export function zoneOptions(current: string): { value: string; label: string }[] {
  const zones: readonly string[] = timeZones
  return (zones.includes(current) ? zones : [current, ...zones]).map((zone) => ({
    value: zone,
    label: zoneName(zone),
  }))
}
