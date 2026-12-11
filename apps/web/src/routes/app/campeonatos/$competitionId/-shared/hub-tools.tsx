import { competitionPlayers, isPublished, type Competition, type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CornerUpLeft, Globe, ListChecks, MapPin, Settings, Share2, Star } from 'lucide-react'
import { Suspense, useMemo, useState, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem, MenuLink, MenuSeparator } from '@/components/ui/menu'
import { Sheet, lazySheet } from '@/components/ui/sheet'
import { useGroupInsights } from '@/lib/data'
import { MoreMenu } from '../../../-shared/confirm-delete'
import { CompetitionMenu } from '../../../-shared/competition-menu'
import { foldedTools, hubTool } from '../../../-shared/hub-fold'
import { HubLevel, LevelCard, useLevel, useLevelTitle } from '../../../-shared/hub-level'
import { useGroupSquad, type Squad } from '../../../-shared/use-squad'
import { useOpenPlayers } from './players-side'
import { useOpenSettings } from './settings/open-settings'
import { ChampionshipReviewItem } from './review/championship-review'

/*
 * A championship's header tools, the pelada's in the same order and fold
 * (`hub-fold.ts`): sharing, settings, the review, who plays, places, the level.
 */

const shareSheet = lazySheet(() =>
  import('./championship-share-sheet').then((module) => module.ChampionshipShareSheet),
)

/** The header's tools that may fold, by their `data-fold` (`foldAttribute`). */
export const championshipTools = ['settings', 'review', 'participants', 'places', 'level'] as const
export type ChampionshipTool = (typeof championshipTools)[number]

/**
 * Sending its public page's link, and opening that page. A group's
 * championship has none until it is published (an address): those who run it
 * are offered to publish it, and no one else has anything to send.
 */
export function ShareChampionship({ competition }: { competition: Competition }) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const settings = useOpenSettings()
  if (!isPublished(competition)) {
    if (settings === undefined) return null
    return (
      <IconButton
        label={intl.formatMessage({ id: 'championship.publish' })}
        data-testid="competition-publish"
        aria-haspopup="dialog"
        className={hubTool}
        onPointerEnter={settings.preload}
        onClick={() => {
          settings.open('general')
        }}
      >
        <Globe aria-hidden="true" />
      </IconButton>
    )
  }
  return (
    <>
      <Menu
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'championship.share' })}
            data-testid="competition-share"
            className={hubTool}
            {...shareSheet.intent}
          >
            <Share2 aria-hidden="true" />
          </IconButton>
        }
      >
        <MenuItem
          testId="competition-share-link"
          icon={<Share2 className="size-4" />}
          onSelect={() => {
            setOpen(true)
          }}
        >
          {intl.formatMessage({ id: 'championship.share.link' })}
        </MenuItem>
        <MenuLink
          testId="competition-public"
          icon={<Globe className="size-4" />}
          link={<Link to="/c/$address" params={{ address: competition.slug ?? competition.id }} />}
        >
          {intl.formatMessage({ id: 'competition.public.open' })}
        </MenuLink>
      </Menu>
      <shareSheet.Sheet open={open} onOpenChange={setOpen} competition={competition} />
    </>
  )
}

/** Only for those who run it: the settings sheet, on its first tab. */
export function SettingsButton() {
  const intl = useIntl()
  const settings = useOpenSettings()
  if (settings === undefined) return null
  return (
    <IconButton
      label={intl.formatMessage({ id: 'championship.settings' })}
      aria-haspopup="dialog"
      data-testid="competition-settings"
      className={hubTool}
      onPointerEnter={settings.preload}
      onFocus={settings.preload}
      onClick={() => {
        settings.open('general')
      }}
    >
      <Settings aria-hidden="true" />
    </IconButton>
  )
}

function SettingsItem() {
  const intl = useIntl()
  const settings = useOpenSettings()
  if (settings === undefined) return null
  return (
    <MenuItem
      testId="competition-settings-item"
      icon={<Settings className="size-4" />}
      onSelect={() => {
        settings.open('general')
      }}
    >
      {intl.formatMessage({ id: 'championship.settings' })}
    </MenuItem>
  )
}

/** Who plays it, opened in the side panel, as a pelada's list of who comes. */
export function PlayersButton({ competition }: { competition: Competition }) {
  const intl = useIntl()
  const open = useOpenPlayers(competition.id)
  if (open === undefined) return null
  const count = competitionPlayers(competition).length
  return (
    <IconButton
      label={intl.formatMessage({ id: 'championship.players.open' }, { count })}
      aria-haspopup="dialog"
      data-testid="competition-players-open"
      className={`relative ${hubTool}`}
      onClick={open}
    >
      <ListChecks aria-hidden="true" />
      <span
        aria-hidden="true"
        className="absolute top-0 -right-1 min-w-4 rounded-full bg-surface px-0.5 text-center text-xs leading-4 font-bold text-text tabular-nums"
      >
        {count}
      </span>
    </IconButton>
  )
}

/**
 * Its people from the group's own pool, with their ratings: only the group's
 * people see it. The group's insights are shared, so this reads them again
 * without deriving them again.
 */
function useChampionshipSquad(competition: Competition, groupId: GroupId): Squad {
  const insights = useGroupInsights(groupId)
  const group = useGroupSquad(groupId, insights)
  const { players, teams } = competition
  return useMemo(() => {
    const ids = competitionPlayers(players === undefined ? { teams } : { players, teams })
    const pool = ids.flatMap((id) => group.byId.get(id) ?? [])
    return { byId: group.byId, pool, poolIds: pool.map((person) => person.id) }
  }, [group.byId, players, teams])
}

/** The average level of who plays it. Its reads wait apart, so the header never does. */
export function ChampionshipLevel({
  competition,
  groupId,
}: {
  competition: Competition
  groupId: GroupId
}) {
  return (
    <Suspense fallback={null}>
      <Level competition={competition} groupId={groupId} />
    </Suspense>
  )
}

function Level({ competition, groupId }: { competition: Competition; groupId: GroupId }) {
  const squad = useChampionshipSquad(competition, groupId)
  return <HubLevel squad={squad} of="championship" />
}

/**
 * Where a narrow header keeps the tools it has no room for: exactly those,
 * read as it opens. The way back to the group sits apart under a line, as it
 * leaves the championship; deleting it, for those who run it, comes last.
 */
export function MoreTools({
  competition,
  groupId,
  manages,
  member,
  tools,
  onPlaces,
  className,
}: {
  competition: Competition
  groupId: GroupId
  manages: boolean
  /** In its group: the level and the way back to the group are theirs. */
  member: boolean
  tools: RefObject<HTMLElement | null>
  onPlaces: () => void
  className: string
}) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'championship.tools.more' })
  const [folded, setFolded] = useState<ReadonlySet<ChampionshipTool>>(new Set(championshipTools))
  const [levelOpen, setLevelOpen] = useState(false)
  /* A line parts the way out from the tools above it, so none when nothing is folded. */
  const above = [...folded].some((tool) => {
    switch (tool) {
      case 'settings':
      case 'review':
      case 'places':
        return manages
      case 'level':
        return member
      case 'participants':
        return true
    }
  })
  function onOpenChange(open: boolean): void {
    if (open) setFolded(foldedTools(tools.current, championshipTools))
  }
  const items = (
    <>
      {manages && folded.has('settings') ? <SettingsItem /> : null}
      {manages && folded.has('review') ? (
        <ChampionshipReviewItem competition={competition} />
      ) : null}
      {folded.has('participants') ? <PlayersItem competition={competition} /> : null}
      {manages && folded.has('places') ? (
        <MenuItem
          testId="competition-places"
          icon={<MapPin className="size-4" />}
          onSelect={onPlaces}
        >
          {intl.formatMessage({ id: 'places.open' })}
        </MenuItem>
      ) : null}
      {member && folded.has('level') ? (
        <Suspense fallback={null}>
          <LevelItem
            competition={competition}
            groupId={groupId}
            onOpen={() => {
              setLevelOpen(true)
            }}
          />
        </Suspense>
      ) : null}
      {member ? (
        <>
          {above ? <MenuSeparator /> : null}
          <MenuLink
            testId="competition-tools-group"
            icon={<CornerUpLeft className="size-4" />}
            link={<Link to="/app/grupo/$groupId" params={{ groupId }} />}
          >
            {intl.formatMessage({ id: 'championship.group.back' })}
          </MenuLink>
        </>
      ) : null}
    </>
  )
  return (
    <>
      {manages ? (
        <CompetitionMenu
          competition={competition}
          groupId={groupId}
          label={label}
          leave
          className={className}
          onOpenChange={onOpenChange}
        >
          {items}
          <MenuSeparator />
        </CompetitionMenu>
      ) : (
        <MoreMenu
          testId={`competition-more-${competition.id}`}
          label={label}
          className={className}
          onOpenChange={onOpenChange}
        >
          {items}
        </MoreMenu>
      )}
      {member ? (
        <LevelSheet
          competition={competition}
          groupId={groupId}
          open={levelOpen}
          onOpenChange={setLevelOpen}
        />
      ) : null}
    </>
  )
}

function PlayersItem({ competition }: { competition: Competition }) {
  const intl = useIntl()
  const open = useOpenPlayers(competition.id)
  if (open === undefined) return null
  return (
    <MenuItem
      testId="competition-tools-players"
      icon={<ListChecks className="size-4" />}
      onSelect={open}
    >
      {intl.formatMessage(
        { id: 'championship.players.open' },
        { count: competitionPlayers(competition).length },
      )}
    </MenuItem>
  )
}

function LevelItem({
  competition,
  groupId,
  onOpen,
}: {
  competition: Competition
  groupId: GroupId
  onOpen: () => void
}) {
  const intl = useIntl()
  const { shown } = useLevel(useChampionshipSquad(competition, groupId))
  return (
    <MenuItem testId="competition-tools-level" icon={<Star className="size-4" />} onSelect={onOpen}>
      {intl.formatMessage({ id: 'championship.level.open' }, { level: shown })}
    </MenuItem>
  )
}

function LevelSheet({
  competition,
  groupId,
  open,
  onOpenChange,
}: {
  competition: Competition
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const title = useLevelTitle('championship')
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="championship-level-sheet"
    >
      <Suspense fallback={null}>
        <LevelSheetCard competition={competition} groupId={groupId} />
      </Suspense>
    </Sheet>
  )
}

function LevelSheetCard({ competition, groupId }: { competition: Competition; groupId: GroupId }) {
  return <LevelCard squad={useChampionshipSquad(competition, groupId)} of="championship" />
}
