import { type GroupLook } from '../../../../-shared/group-mark'
import { Bar, ScreenSkeleton } from '../../../../-shared/screen-skeleton'

const rows = Array.from({ length: 10 }, (_, index) => index)
const chips = Array.from({ length: 4 }, (_, index) => index)

/** The affinity screen while its reads arrive: the toolbar, the level chips, then rows of pairs. */
export function AffinitySkeleton({
  group,
  title,
}: {
  group: GroupLook | undefined
  title: string
}) {
  return (
    <ScreenSkeleton group={group} title={title}>
      <Bar className="h-4 w-80 max-w-full" />
      <div className="flex items-center gap-2">
        <Bar className="h-11 min-w-0 flex-1 rounded-full @2xl/screen:max-w-xs @2xl/screen:flex-none @2xl/screen:basis-80 md:h-9" />
        <Bar className="hidden h-9 w-40 rounded-full @2xl/screen:ml-auto @2xl/screen:block" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {chips.map((chip) => (
          <Bar key={chip} className="h-9 w-28 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-x-8 @3xl/screen:grid-cols-2">
        {rows.map((row) => (
          <div key={row} className="flex min-h-14 items-center gap-3 border-b border-border py-1.5">
            <Bar className="size-8 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Bar className="h-3.5 w-40 max-w-full" />
              <Bar className="h-3 w-28 max-w-full" />
            </div>
            <Bar className="h-11 w-36 rounded-full md:h-9 md:w-28" />
          </div>
        ))}
      </div>
    </ScreenSkeleton>
  )
}
