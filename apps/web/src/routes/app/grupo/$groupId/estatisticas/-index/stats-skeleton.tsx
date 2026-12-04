import { type GroupLook } from '../../../../-shared/group-mark'
import { Bar, Block, ScreenSkeleton } from '../../../../-shared/screen-skeleton'

/**
 * The statistics while their reads arrive, laid out as the screen: the tabs,
 * the filters under them, then the overview's tiles and its first chart.
 */
export function StatsSkeleton({ group, title }: { group: GroupLook | undefined; title: string }) {
  return (
    <ScreenSkeleton group={group} title={title}>
      <div className="flex flex-col gap-4">
        {/* The tabs are underlined words, not chips. */}
        <div className="flex min-h-11 items-center gap-6 overflow-hidden border-b border-border">
          {Array.from({ length: 6 }, (_, index) => (
            <Bar key={index} className="h-4 w-20 shrink-0" />
          ))}
        </div>
        <div className="flex gap-2 overflow-hidden pt-4">
          {Array.from({ length: 3 }, (_, index) => (
            <Bar key={index} className="h-11 w-36 shrink-0 rounded-full md:h-9" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 pt-4 @3xl/screen:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Block key={index} className="h-24" />
          ))}
        </div>
        <Block className="h-64" />
      </div>
    </ScreenSkeleton>
  )
}
