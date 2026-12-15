import { Bar, Block } from '@/components/ui/skeleton'

/*
 * `PlayerView` before its numbers arrive: the card, the heading, the four
 * counts and the tabs, at the sizes they are drawn, so nothing moves when they
 * come. Reads no data, so a panel can show it before its own code is here.
 */
export function PlayerViewSkeleton() {
  return (
    <div className="@container flex flex-col gap-6" data-testid="player-view-loading">
      <div className="flex flex-col items-center gap-4 @xl:flex-row @xl:items-start @xl:gap-6">
        <div className="zoom-75 @xl:zoom-100">
          <Block className="aspect-418/597 w-60 rounded-3xl" />
        </div>
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3 @xl:gap-4">
          <div className="flex min-w-0 flex-col gap-1.5 @xl:gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Bar className="h-8 w-48 max-w-full @xl:h-9" />
              <Bar className="h-6 w-10 shrink-0 rounded-full" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Bar className="h-6 w-20 rounded-full" />
              <Bar className="h-6 w-24 rounded-full" />
            </div>
          </div>
          <div className="grid max-w-md grid-cols-4 gap-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Block key={index} className="h-17 @xl:h-20" />
            ))}
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col max-md:min-h-dvh">
        <div className="flex min-h-12 items-center gap-6 overflow-hidden border-b border-border px-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Bar key={index} className="h-4 w-24 shrink-0" />
          ))}
        </div>
        <div className="flex flex-col gap-4 pt-4">
          <Block className="h-32" />
          <Block className="h-20" />
          <Block className="h-20" />
        </div>
      </div>
    </div>
  )
}
