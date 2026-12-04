import { type Group } from '@repo/domain'
import { useMemo } from 'react'
import { useGroupCompetitions } from '@/lib/data'
import { NewChampionshipSheet } from '../../campeonatos/-shared/new-championship-sheet'

/**
 * A new championship from anywhere. What it starts from (the group's past
 * championships) is read here, once the drawer is asked for, so a header that
 * only offers it reads nothing more.
 */
export function QuickChampionshipSheet({
  group,
  open,
  onOpenChange,
}: {
  group: Group
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const competitions = useGroupCompetitions(group.id)
  const past = useMemo(
    () => [...competitions].sort((a, b) => b.id.localeCompare(a.id)),
    [competitions],
  )
  return <NewChampionshipSheet group={group} past={past} open={open} onOpenChange={onOpenChange} />
}
