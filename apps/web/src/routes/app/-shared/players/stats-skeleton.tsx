import { GroupMark, type GroupLook } from '../group-mark'
import { Bar, Block } from '@/components/ui/skeleton'
import { ScreenSkeleton } from '../screen-skeleton'

export function StatsSkeleton({ group, title }: { group: GroupLook | undefined; title: string }) {
  return (
    <ScreenSkeleton
      mark={group && <GroupMark group={group} zoomable={false} />}
      groupName={group?.name}
      title={title}
    >
      <div className="flex flex-col gap-4">
        <div className="flex min-h-11 items-center gap-6 overflow-hidden border-b border-border">
          {Array.from({ length: 7 }, (_, index) => (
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
