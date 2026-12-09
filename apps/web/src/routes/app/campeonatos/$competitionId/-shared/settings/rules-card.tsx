import { type CompetitionSettings } from '@repo/domain'
import { type ReactNode } from 'react'
import { type Championship } from '@/lib/competition/use-championship'

export function Card({ children }: { children: ReactNode }) {
  return (
    /* Its rows lay out by the width the sheet gives them, not the window's. */
    <div className="@container flex flex-col gap-3 rounded-2xl border border-border p-4">
      {children}
    </div>
  )
}

export type SectionProps = {
  championship: Championship
  settings: CompetitionSettings
  save: (after: CompetitionSettings) => void
}
