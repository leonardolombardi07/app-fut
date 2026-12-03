import { gamesRange, type Bonds, type GroupId, type PlayerId, type SessionId } from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import {
  useBonds,
  useGroup,
  usePlayers,
  useStanding,
  useViewer,
  type GroupInsights,
} from '@/lib/data'
import { absoluteUrl } from '@/lib/share'
import { PlayerAvatar } from '../player-avatar'
import { Duel } from '../stats/duel'
import { automaticGames } from '../stats/games-filter'
import { type Period } from '../stats/period'
import { allSources } from '../stats/scope'
import { useStats } from '../stats/use-stats'
import { focusParam, type CompareFocus } from './focus'
import { useContenders, type Candidate } from './use-contenders'

/** Chooses one side of the mano a mano. Choosing nobody clears it. */
export function ContenderPicker({
  side,
  value,
  other,
  contenders,
  onChange,
}: {
  side: 'a' | 'b'
  value: PlayerId | undefined
  /** Who is on the other side, so nobody is held up against themselves. */
  other: PlayerId | undefined
  contenders: ReadonlyMap<PlayerId, Candidate>
  onChange: (playerId: PlayerId | undefined) => void
}) {
  const intl = useIntl()
  const options = [...contenders].filter(([id]) => id !== other)
  const here = options.filter(([, person]) => person.here)
  const rest = options.filter(([, person]) => !person.here)
  return (
    <Combobox
      label={intl.formatMessage({ id: side === 'a' ? 'compare.first' : 'compare.second' })}
      value={value ?? ''}
      data-testid={`compare-${side}`}
      options={[
        { value: '', label: intl.formatMessage({ id: 'compare.choose' }) },
        ...[...here, ...rest].map(([id, person]) => ({
          value: id,
          label: person.name,
          media: <PlayerAvatar player={person.player} size="sm" zoomable={false} />,
          ...(here.length > 0 && rest.length > 0
            ? {
                group: intl.formatMessage({
                  id: person.here ? 'compare.playing' : 'compare.others',
                }),
              }
            : {}),
        })),
      ]}
      onValueChange={(chosen) => {
        onChange([...contenders.keys()].find((key) => key === chosen))
      }}
    />
  )
}

/**
 * Who knows whom, for who may see the group's ties; nothing for anyone else,
 * so "they do not know each other" is never said from half the facts. A
 * component, so it is only worked out where it is mounted (the tab).
 */
export function WithBonds({
  groupId,
  insights,
  children,
}: {
  groupId: GroupId
  insights: GroupInsights
  children: (bonds: Bonds | undefined) => ReactNode
}) {
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const seesTies = can('ties.view')
  const bonds = useBonds(groupId, insights, seesTies)
  return children(seesTies ? bonds : undefined)
}

/** Everything the group played, for where no period is picked. */
const allTime: Period = { kind: 'all' }

/**
 * Mano a mano away from the statistics' tab: on its own page (from a
 * session's teams, a profile, the home) and in the player's panel. The same
 * view as the tab, over all time, since there is no period to pick here.
 * Mounted only while it is shown: it reads the group's whole history.
 */
export function ManoAMano({
  groupId,
  insights,
  a,
  b,
  onChange,
  place,
  sessionId,
  extra,
  hint = false,
  focus,
  onFocusChange,
}: {
  groupId: GroupId
  insights: GroupInsights
  a: PlayerId | undefined
  b: PlayerId | undefined
  onChange: (side: 'a' | 'b', playerId: PlayerId | undefined) => void
  /** A page picks both sides; the panel is about one player and picks the other. */
  place: 'page' | 'panel'
  /** The session it was opened from, whose players come first. */
  sessionId?: SessionId
  /** Under what is between them, e.g. trading the two between the session's teams. */
  extra?: ReactNode
  /** In the panel beside a table: another row pressed is the other side. */
  hint?: boolean
  /** What is compared, kept by the caller: in the address, or in the panel's view. */
  focus: CompareFocus
  onFocusChange: (focus: CompareFocus) => void
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const { standing, can } = useStanding(groupId, viewer.playerId)
  const group = useGroup(groupId)
  const players = usePlayers()
  const contenders = useContenders(groupId, insights, sessionId)
  const seesTies = can('ties.view')
  const bonds = useBonds(groupId, insights, seesTies)
  const { stats } = useStats(groupId, insights, allTime, allSources)
  const minGames = useMemo(() => gamesRange(automaticGames, stats).min, [stats])
  const periodLabel = intl.formatMessage({ id: 'stats.period.all' })
  /* Shared from here, it leads to the statistics' tab, which anyone who played can open. */
  const chosenFocus = focusParam(focus)
  const query = new URLSearchParams({
    aba: 'duelo',
    periodo: 'tudo',
    ...(chosenFocus === undefined ? {} : { foco: chosenFocus }),
    ...(a === undefined ? {} : { a }),
    ...(b === undefined ? {} : { b }),
  })

  const pickers =
    place === 'page' ? (
      <div className="grid grid-cols-2 gap-3 @3xl:gap-8">
        {(['a', 'b'] as const).map((side) => (
          <ContenderPicker
            key={side}
            side={side}
            value={side === 'a' ? a : b}
            other={side === 'a' ? b : a}
            contenders={contenders}
            onChange={(id) => {
              onChange(side, id)
            }}
          />
        ))}
      </div>
    ) : (
      /* Over the second player's column, when there is room for two. */
      <div className="flex flex-col gap-1 @3xl:ml-auto @3xl:w-1/2 @3xl:pl-4">
        <ContenderPicker
          side="b"
          value={b}
          other={a}
          contenders={contenders}
          onChange={(id) => {
            onChange('b', id)
          }}
        />
        {hint ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="roster.panel.compareHint" />
          </p>
        ) : null}
      </div>
    )

  return (
    <div className="@container flex flex-col gap-4">
      <Duel
        stats={stats}
        players={players}
        minGames={minGames}
        a={a}
        b={b}
        onChange={(next) => {
          if (next.a !== a) onChange('a', next.a)
          if (next.b !== b) onChange('b', next.b)
        }}
        origin={{
          groupName: group?.name ?? '',
          periodLabel,
          url: absoluteUrl(`/app/grupo/${groupId}/estatisticas?${query.toString()}`),
        }}
        /* Attributes and who knows whom are the group's own. */
        skills={standing === 'outsider' ? undefined : contenders}
        {...(seesTies ? { bonds } : {})}
        pickers={pickers}
        extra={extra}
        skillsFirst={sessionId !== undefined}
        scope={intl.formatMessage({ id: 'stats.duel.allTime' })}
        focus={focus}
        onFocusChange={onFocusChange}
      />
    </div>
  )
}
