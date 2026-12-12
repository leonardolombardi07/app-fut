import { defaultTimeZone } from '@repo/domain'
import { type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { useFormat, type Format } from '@/lib/format'
import { ClockProvider } from '@/lib/intl'
import { deviceTimeZone, wallClockIn } from '@/lib/local-time'
import { useZoneName } from './time-zones'

type ItemClockValue = {
  /** Formats on the item's own clock. */
  format: Format
  /**
   * "hora de Manaus" when the item's clock shows `at` other than the device's
   * does, so the reader would take it for their own time; else nothing.
   */
  note: (at: string) => string | undefined
}

/**
 * One item of a page across groups (Voce, Descobrir, the group switcher) on
 * its own clock, a pelada's group's (`groupTimeZone`) or a championship's own
 * (`competitionTimeZone`), never on one clock for the page:
 * a Manaus pelada at 20h reads 20h wherever it is listed (C25.16). Absent: the
 * app's default, as an answer from an API before the zone was served.
 */
export function ItemClock({
  timeZone,
  children,
}: {
  timeZone: string | undefined
  children: (clock: ItemClockValue) => ReactNode
}) {
  return (
    <ClockProvider timeZone={timeZone ?? defaultTimeZone}>
      <OnClock>{children}</OnClock>
    </ClockProvider>
  )
}

function OnClock({ children }: { children: (clock: ItemClockValue) => ReactNode }) {
  const format = useFormat()
  const note = useZoneNote()
  return <>{children({ format, note })}</>
}

/**
 * Under an `ItemClock` or `ClockProvider`: "hora de Manaus" for an instant its
 * clock shows other than the device's does, else nothing. Compared by what the
 * two clocks show, not by name: Bahia and Sao Paulo read the same, so naming
 * one would only be noise.
 */
export function useZoneNote(): (at: string) => string | undefined {
  const intl = useIntl()
  const nameOf = useZoneName()
  const zone = intl.timeZone ?? defaultTimeZone
  const device = deviceTimeZone()
  return (at) => {
    if (zone === device) return undefined
    const here = wallClockIn(at, zone)
    const there = wallClockIn(at, device)
    if (here.day === there.day && here.time === there.time) return undefined
    return intl.formatMessage({ id: 'timeZone.note' }, { zone: nameOf(zone) })
  }
}
