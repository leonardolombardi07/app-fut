import { type ComponentProps, type ReactNode } from 'react'

import {
  TeamNamesFrom,
  TeamNamesProvider as PlaceNames,
  useTeamNamesSource,
} from '@/lib/team-label'

import { SideProvider, useOpenSide, type SideRender } from './player-peek'

/**
 * `TeamNamesProvider` for the signed-in app: what the screens below open
 * beside them is drawn by the shell, above this provider, so each view opened
 * is wrapped to number the teams as the screen does.
 */
export function TeamNamesProvider({ place, children }: ComponentProps<typeof PlaceNames>) {
  return (
    <PlaceNames place={place}>
      <SideNames>{children}</SideNames>
    </PlaceNames>
  )
}

function SideNames({ children }: { children: ReactNode }) {
  const open = useOpenSide()
  const source = useTeamNamesSource()
  if (open === undefined || source === undefined) return children
  const openShell = open
  const names = source
  function openNamed(key: string, render: SideRender): void {
    openShell(key, function named(close) {
      return <TeamNamesFrom source={names}>{render(close)}</TeamNamesFrom>
    })
  }
  return <SideProvider open={openNamed}>{children}</SideProvider>
}
