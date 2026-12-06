import {
  dayStats,
  displayName,
  rankDay,
  matchResultOf,
  sideStart,
  type DayPlayerRow,
  type DayStat,
  type PlayerId,
  type Session,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useIntl, type IntlShape } from 'react-intl'
import { createInvite, useGroup, useInvites, usePlayers, useStanding, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { resultText } from '@/lib/match-result'
import { absoluteUrl } from '@/lib/share'
import { sessionWhen } from '../../../-shared/session-panel'
import { plain } from '../../../-shared/share/send'
import { type CardSection, type ShareCard } from '../../../-shared/share/share-image'
import { ShareSheet, type ShareChoice } from '../../../-shared/share/share-sheet'
import { useSessionPlay, type SessionPlay } from './use-session-play'
import { sideName } from '@/lib/team-label'

/** The leaders a message can carry: the ones people talk about after a pelada. */
const leaderStats = ['goals', 'assists', 'wins', 'saves', 'cards'] as const
type LeaderStat = (typeof leaderStats)[number]

/** A part of the day's message, each one on or off. */
type DayPart = 'table' | 'matches' | LeaderStat

const partLabel: Record<DayPart, MessageKey> = {
  table: 'share.part.table',
  matches: 'share.part.matches',
  goals: 'share.part.goals',
  assists: 'share.part.assists',
  wins: 'share.part.wins',
  saves: 'share.part.saves',
  cards: 'share.part.cards',
}

const leaderHead: Record<LeaderStat, MessageKey> = {
  goals: 'share.text.goals.head',
  assists: 'share.text.assists.head',
  wins: 'share.text.wins.head',
  saves: 'share.text.saves.head',
  cards: 'share.text.cards.head',
}

/** On when the sheet opens: what a group chat wants to read the morning after. */
const usual: readonly DayPart[] = ['table', 'matches', 'goals', 'assists']

/** As the day's card shows them: a table from two games, as the screen does. */
const fewestGames = 2
const shownMatches = 5
const shownLeaders = 5

function isLeaderStat(stat: DayStat): stat is LeaderStat {
  return leaderStats.some((one) => one === stat)
}

/** What of the day there is to share: a day with only a tally has its scorers and nothing else. */
function partsOf(play: SessionPlay): DayPart[] {
  const parts: DayPart[] = []
  if (play.table.games >= fewestGames) parts.push('table')
  if (playedMatches(play).length > 0) parts.push('matches')
  for (const stat of dayStats(play.leaders, play.day.goals)) {
    if (isLeaderStat(stat)) parts.push(stat)
  }
  return parts
}

/** Counted matches, newest first: a live one is a score in progress, marked as such. */
function playedMatches(play: SessionPlay) {
  return play.matches
    .filter((match) => match.status === 'live' || match.status === 'finished')
    .reverse()
}

/** Rows ranked by a stat, sharing a place when level. */
function ranked(rows: readonly DayPlayerRow[], value: (row: DayPlayerRow) => number) {
  return rows.slice(0, shownLeaders).map((row) => ({
    row,
    position: 1 + rows.filter((other) => value(other) > value(row)).length,
  }))
}

function leaderValue(stat: LeaderStat, row: DayPlayerRow): number {
  switch (stat) {
    case 'goals':
      return row.goals
    case 'assists':
      return row.assists
    case 'wins':
      return row.won
    case 'saves':
      return row.saves
    case 'cards':
      return row.red * 2 + row.yellow
  }
}

/** The day's message, in the order the screen shows it, with only the chosen parts. */
function dayMessage({
  intl,
  play,
  chosen,
  head,
  url,
  nameOf,
}: {
  intl: IntlShape
  play: SessionPlay
  chosen: ReadonlySet<DayPart>
  head: string
  url: string
  nameOf: (playerId: PlayerId) => string
}): string {
  const blocks = [head]
  const { day, table } = play
  if (day.goals > 0) {
    blocks.push(
      intl.formatMessage(
        { id: day.matches > 0 ? 'share.text.day.total' : 'share.text.day.goals' },
        { goals: day.goals, matches: day.matches },
      ),
    )
  }
  if (chosen.has('table') && table.games >= fewestGames) {
    blocks.push(
      [
        intl.formatMessage({ id: 'share.text.table.head' }),
        ...table.rows.map((row) =>
          intl.formatMessage(
            { id: 'share.text.table.row' },
            {
              position: row.rank,
              team: plain(sideName(intl, table.teams.get(row.teamId))),
              points: row.points,
              won: row.won,
              drawn: row.drawn,
              lost: row.lost,
            },
          ),
        ),
      ].join('\n'),
    )
  }
  const matches = playedMatches(play).slice(0, shownMatches)
  if (chosen.has('matches') && matches.length > 0) {
    blocks.push(
      [
        intl.formatMessage({ id: 'share.text.matches.head' }),
        ...matches.map((match) => {
          const events = play.eventsByMatch.get(match.id) ?? []
          /* Who played is the match's own sides, never the day's teams of now. */
          const home = sideStart(match, events, 'home')
          const away = sideStart(match, events, 'away')
          return intl.formatMessage(
            { id: match.status === 'live' ? 'share.text.match.live' : 'share.text.match.row' },
            {
              home: plain(sideName(intl, home)),
              away: plain(sideName(intl, away)),
              score: resultText(intl, matchResultOf(match, events), {
                home: plain(sideName(intl, home)),
                away: plain(sideName(intl, away)),
              }),
            },
          )
        }),
      ].join('\n'),
    )
  }
  for (const stat of leaderStats) {
    if (!chosen.has(stat)) continue
    const rows = rankDay(play.leaders, stat)
    if (rows.length === 0) continue
    blocks.push(
      [
        intl.formatMessage({ id: leaderHead[stat] }),
        ...ranked(rows, (row) => leaderValue(stat, row)).map(({ row, position }) =>
          intl.formatMessage(
            { id: 'share.text.rank.row' },
            {
              position,
              name: plain(nameOf(row.playerId)),
              value:
                stat === 'cards'
                  ? intl.formatMessage(
                      { id: 'share.text.cards.value' },
                      { yellow: row.yellow, red: row.red },
                    )
                  : intl.formatNumber(leaderValue(stat, row)),
            },
          ),
        ),
      ].join('\n'),
    )
  }
  blocks.push(intl.formatMessage({ id: 'share.text.link' }, { url }))
  return blocks.join('\n\n')
}

/** The day as a picture: the same parts as the message, drawn as a recap card. */
function dayCard({
  intl,
  play,
  chosen,
  title,
  subtitle,
  url,
  nameOf,
}: {
  intl: IntlShape
  play: SessionPlay
  chosen: ReadonlySet<DayPart>
  title: string
  subtitle: string
  url: string
  nameOf: (playerId: PlayerId) => string
}): ShareCard {
  const { day, table } = play
  const sections: CardSection[] = []
  if (chosen.has('table') && table.games >= fewestGames) {
    sections.push({
      kind: 'rows',
      title: intl.formatMessage({ id: 'share.part.table' }),
      rows: table.rows.map((row) => ({
        position: row.rank,
        name: sideName(intl, table.teams.get(row.teamId)),
        value: intl.formatMessage({ id: 'share.image.points' }, { points: row.points }),
      })),
    })
  }
  const matches = playedMatches(play).slice(0, shownMatches)
  if (chosen.has('matches') && matches.length > 0) {
    sections.push({
      kind: 'matches',
      title: intl.formatMessage({ id: 'share.part.matches' }),
      matches: matches.map((match) => {
        const events = play.eventsByMatch.get(match.id) ?? []
        const names = {
          home: sideName(intl, sideStart(match, events, 'home')),
          away: sideName(intl, sideStart(match, events, 'away')),
        }
        return {
          line: intl.formatMessage(
            { id: 'share.text.match.row' },
            { ...names, score: resultText(intl, matchResultOf(match, events), names) },
          ),
          live: match.status === 'live',
        }
      }),
    })
  }
  for (const stat of leaderStats) {
    if (!chosen.has(stat)) continue
    const rows = rankDay(play.leaders, stat)
    if (rows.length === 0) continue
    sections.push({
      kind: 'rows',
      title: intl.formatMessage({ id: partLabel[stat] }),
      rows: ranked(rows, (row) => leaderValue(stat, row)).map(({ row, position }) => ({
        position,
        name: nameOf(row.playerId),
        value:
          stat === 'cards'
            ? intl.formatMessage(
                { id: 'share.text.cards.value' },
                { yellow: row.yellow, red: row.red },
              )
            : intl.formatNumber(leaderValue(stat, row)),
      })),
    })
  }
  return {
    kind: 'day',
    title,
    subtitle,
    summary:
      day.goals > 0
        ? intl.formatMessage(
            { id: day.matches > 0 ? 'share.text.day.total' : 'share.text.day.goals' },
            { goals: day.goals, matches: day.matches },
          )
        : undefined,
    sections,
    footer: url,
  }
}

/**
 * The day's share sheet. Its data is read only while it is open: the day's
 * matches and leaders as the overview projects them, and names. No ratings,
 * levels, ties or money ever go in a message.
 */
export function SessionShareSheet({
  open,
  onOpenChange,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session
}) {
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(session.groupId)
  const viewer = useViewer()
  const { can } = useStanding(session.groupId, viewer.playerId)
  const invites = useInvites(session.groupId)
  const players = usePlayers()
  const play = useSessionPlay(session.id)
  const parts = partsOf(play)
  const when = sessionWhen(intl, format, session)
  const groupName = group?.name ?? ''
  const page = absoluteUrl(`/app/pelada/${session.id}`)

  function nameOf(playerId: PlayerId): string {
    const player = players.get(playerId)
    return player === undefined ? '' : displayName(player)
  }

  const title = intl.formatMessage({ id: 'share.day.title' })

  /* Nothing played yet: the message is the invite, made on sending by an organizer. */
  if (parts.length === 0) {
    /* An invite asks people to confirm: only for a day still ahead. */
    const ahead = session.status === 'scheduled'
    const invite = ahead ? invites.find((row) => row.sessionId === session.id) : undefined
    const mints = ahead && invite === undefined && can('session.manage')
    const shown = invite === undefined ? page : absoluteUrl(`/i/${invite.id}`)
    function inviteText(url: string): string {
      return intl.formatMessage(
        { id: url === page ? 'session.share.view' : 'session.share.message' },
        { group: groupName, when, url },
      )
    }
    return (
      <ShareSheet<never>
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        kicker={groupName}
        text={(_chosen, url) => inviteText(url)}
        url={shown}
        makeUrl={
          mints
            ? async () => {
                const made = await createInvite({
                  groupId: session.groupId,
                  sessionId: session.id,
                  requires: 'nothing',
                })
                return made === undefined ? page : absoluteUrl(`/i/${made}`)
              }
            : undefined
        }
        testId="session-share-sheet"
      />
    )
  }

  const options: ShareChoice<DayPart>[] = parts.map((part) => ({
    id: part,
    label: intl.formatMessage({ id: partLabel[part] }),
  }))
  const initial = parts.filter((part) => usual.includes(part))
  const head = intl.formatMessage(
    { id: 'share.text.day.head' },
    { group: plain(session.name ?? groupName), when },
  )
  return (
    <ShareSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      kicker={groupName}
      choices={{
        label: intl.formatMessage({ id: 'share.parts' }),
        options,
        /* A day with none of the usual parts (only cards, say) starts with all it has. */
        initial: initial.length > 0 ? initial : parts,
      }}
      text={(chosen, url) => dayMessage({ intl, play, chosen, head, url, nameOf })}
      card={(chosen, url) =>
        dayCard({
          intl,
          play,
          chosen,
          title: session.name ?? groupName,
          subtitle: when,
          url,
          nameOf,
        })
      }
      fileName="pelada.png"
      url={page}
      testId="session-share-sheet"
    />
  )
}
