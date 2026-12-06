import { type GroupLook } from '../../../-shared/group-mark'
import { Bar, Block, ScreenSkeleton, SectionSkeleton } from '../../../-shared/screen-skeleton'

/**
 * The group's home while its reads arrive, laid out as `GroupHome`: the
 * organizer's quick actions, then the peladas and championships, the to-dos and the
 * group's stories beside the person's corner.
 */
export function HomeSkeleton({
  group,
  shortcuts,
}: {
  group: GroupLook | undefined
  /** How many "create" shortcuts the viewer will see: they lead the screen. */
  shortcuts: number
}) {
  return (
    <ScreenSkeleton group={group}>
      <div className="flex flex-col gap-6">
        {shortcuts === 0 ? null : (
          <div className="-mx-4 flex gap-2 overflow-hidden px-4 md:mx-0 md:flex-wrap md:px-0">
            {Array.from({ length: shortcuts }, (_, index) => (
              <Bar key={index} className="h-9 w-36 shrink-0 rounded-xl" />
            ))}
          </div>
        )}
        <div className="flex flex-col gap-6 @3xl/screen:grid @3xl/screen:grid-cols-3 @3xl/screen:items-start @3xl/screen:gap-8">
          <div className="flex flex-col gap-6 @3xl/screen:col-span-2">
            {/* The peladas and the championships, a pair: side by side where the column is wide. */}
            <div className="@container/pair">
              <div className="grid grid-cols-1 gap-6 @3xl/pair:grid-cols-2">
                <SectionSkeleton>
                  <Block className="h-72" />
                </SectionSkeleton>
                <SectionSkeleton>
                  <Block className="h-24 @3xl/pair:h-72" />
                </SectionSkeleton>
              </div>
            </div>
            {/* The statistics' tiles. */}
            <SectionSkeleton>
              <Block className="h-32" />
            </SectionSkeleton>
            {/* The group's stories, as the home holds their place. */}
            <Block className="h-56" />
          </div>
          <div className="flex flex-col gap-6">
            <Block className="h-48" />
            <Block className="h-64" />
          </div>
        </div>
      </div>
    </ScreenSkeleton>
  )
}
