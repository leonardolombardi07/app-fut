import {
  displayName,
  recordRate,
  resultPoints,
  type GroupId,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card, StageCard } from '@/components/ui/card'
import { type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { scoreText, space } from '@/lib/punctuation'
import { PlayerLink } from '../../../-shared/player-peek'
import { ResultDisc, ResultRecord, countsOf } from '../../../-shared/result-disc'
import { Section } from '../../../-shared/screen'
import { Faces } from '../../../-shared/stats/faces'
import { type Period } from '../../../-shared/stats/period'
import { allSources } from '../../../-shared/stats/scope'
import { useStats } from '../../../-shared/stats/use-stats'
import { EmptyBlock } from './empty-block'
import { HeaderLinks, headerLinkClass } from './header-links'
import { pulseOf, type Pulse } from './pulse'

/*
 * The whole history, every source: the same input the statistics screen reads
 * for its running totals, so the shared cache computes it once for both.
 */
const allTime: Period = { kind: 'all' }

/** Against one person a draw says little: the wins each way do. */
const headToHead = ['won', 'lost'] as const

const nameClass = 'font-semibold underline-offset-4 hover:underline'

/** A player's name, opening them beside the home. */
function Name({ id, players }: { id: PlayerId; players: ReadonlyMap<PlayerId, Player> }) {
  const player = players.get(id)
  if (player === undefined) return null
  return (
    <PlayerLink playerId={id} className={nameClass}>
      {displayName(player)}
    </PlayerLink>
  )
}

/** Names of equals, "A, B e C", each one a link. */
function Names({
  ids,
  players,
}: {
  ids: readonly PlayerId[]
  players: ReadonlyMap<PlayerId, Player>
}) {
  const intl = useIntl()
  return (
    <>
      {intl.formatList(
        ids.map((id) => <Name key={id} id={id} players={players} />),
        { type: 'conjunction' },
      )}
    </>
  )
}

/**
 * One story in the celebration register: what it is, the big number, who.
 * A card of a strip on a phone, a cell of a grid where there is room.
 */
function Story({
  testId,
  kicker,
  value,
  faces,
  who,
  detail,
}: {
  testId: string
  kicker: ReactNode
  value: ReactNode
  faces: ReactNode
  who: ReactNode
  detail?: ReactNode
}) {
  return (
    <li className="flex w-4/5 max-w-sm shrink-0 snap-start @xl/pulse:w-auto @xl/pulse:max-w-none">
      <StageCard className="flex flex-1 flex-col gap-3" data-testid={testId}>
        <p className="font-teletext text-lg tracking-widest text-volt uppercase">{kicker}</p>
        <p className="font-stencil text-4xl leading-none uppercase">{value}</p>
        <div className="mt-auto flex items-center gap-3 border-t border-stage-line pt-3">
          {faces}
          <div className="min-w-0 flex-1 text-sm">
            <p className="text-on-stage">{who}</p>
            {detail === undefined ? null : <p className="text-on-stage-muted">{detail}</p>}
          </div>
        </div>
      </StageCard>
    </li>
  )
}

function Tied({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="block text-on-stage-muted">
      <FormattedMessage id="home.pulse.tied" values={{ count }} />
    </span>
  )
}

/** The viewer's own corner of the stories, in the calm register: it is about them. */
function Mine({ mine, players }: { mine: Pulse['mine']; players: ReadonlyMap<PlayerId, Player> }) {
  const format = useFormat()
  const rows = [
    ...(mine.partner === undefined
      ? []
      : [
          {
            id: 'partner',
            label: <FormattedMessage id="home.pulse.mine.partner" />,
            playerId: mine.partner.playerId,
            aside: null,
            detail: (
              <FormattedMessage
                id="home.pulse.mine.partnerDetail"
                values={{
                  rate: format.percent(
                    recordRate({
                      games: mine.partner.games,
                      points: mine.partner.won * resultPoints.won + mine.partner.drawn,
                    }),
                  ),
                  count: mine.partner.games,
                }}
              />
            ),
          },
        ]),
    ...(mine.victim === undefined
      ? []
      : [
          {
            id: 'victim',
            label: <FormattedMessage id="home.pulse.mine.victim" />,
            playerId: mine.victim.playerId,
            aside: <ResultRecord record={countsOf(mine.victim)} only={headToHead} />,
            detail: null,
          },
        ]),
    ...(mine.nemesis === undefined
      ? []
      : [
          {
            id: 'nemesis',
            label: <FormattedMessage id="home.pulse.mine.nemesis" />,
            playerId: mine.nemesis.playerId,
            aside: <ResultRecord record={countsOf(mine.nemesis)} only={headToHead} />,
            detail: null,
          },
        ]),
  ]
  if (rows.length === 0) return null
  return (
    <li className="flex w-4/5 max-w-sm shrink-0 snap-start @xl/pulse:w-auto @xl/pulse:max-w-none">
      <Card className="flex flex-1 flex-col gap-1" data-testid="pulse-mine">
        <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="home.pulse.mine.title" />
        </h3>
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-2">
              <Faces ids={[row.playerId]} players={players} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-text-muted">{row.label}</p>
                <p className="truncate">
                  <Name id={row.playerId} players={players} />
                </p>
                {row.detail === null ? null : <p className="text-text-muted">{row.detail}</p>}
              </div>
              {row.aside === null ? null : <div className="shrink-0">{row.aside}</div>}
            </li>
          ))}
        </ul>
      </Card>
    </li>
  )
}

/**
 * "O grupo agora": what the statistics say is happening, as stories rather
 * than tables. A live winning run against the group's record, a scoring race,
 * who is in form, the best duo, the classic, the best connection, and the
 * viewer's own partner, victim and nemesis. Loaded and computed after the
 * home is drawn: the pairs and rivalries are the costly part of the statistics.
 */
export function PulseSection({
  groupId,
  viewerId,
  insights,
  players,
}: {
  groupId: GroupId
  viewerId: PlayerId
  insights: GroupInsights
  players: ReadonlyMap<PlayerId, Player>
}) {
  const intl = useIntl()
  const format = useFormat()
  const { stats } = useStats(groupId, insights, allTime, allSources)
  const pulse = useMemo(() => pulseOf(stats, viewerId), [stats, viewerId])
  const { run, chase, form, duo, classic, service } = pulse

  const cards: ReactNode[] = []
  if (run) {
    cards.push(
      <Story
        key="run"
        testId="pulse-run"
        kicker={<FormattedMessage id="home.pulse.run.kicker" />}
        value={<FormattedMessage id="home.pulse.run.value" values={{ count: run.wins }} />}
        faces={<Faces ids={run.ids} players={players} />}
        who={<Names ids={run.ids} players={players} />}
        detail={
          <FormattedMessage
            id="home.pulse.run.record"
            values={{ state: run.state, left: run.record - run.wins, record: run.record }}
          />
        }
      />,
    )
  }
  if (chase) {
    const ids = chase.leaders.map((row) => row.playerId)
    const goals = chase.leaders[0]?.goals ?? 0
    cards.push(
      chase.chaser === undefined ? (
        <Story
          key="chase"
          testId="pulse-chase"
          kicker={<FormattedMessage id="home.pulse.chase.kicker" />}
          value={<FormattedMessage id="common.goals" values={{ count: goals }} />}
          faces={<Faces ids={ids} players={players} />}
          who={<Names ids={ids} players={players} />}
          detail={<FormattedMessage id="home.pulse.chase.tie" values={{ goals }} />}
        />
      ) : (
        <Story
          key="chase"
          testId="pulse-chase"
          kicker={<FormattedMessage id="home.pulse.chase.kicker" />}
          value={<FormattedMessage id="common.goals" values={{ count: chase.chaser.goals }} />}
          faces={<Faces ids={[chase.chaser.playerId, ...ids]} players={players} />}
          who={
            <FormattedMessage
              id="home.pulse.chase.gap"
              values={{
                chaser: <Name id={chase.chaser.playerId} players={players} />,
                leader: <Names ids={ids} players={players} />,
                gap: chase.gap,
              }}
            />
          }
          detail={<FormattedMessage id="home.pulse.chase.leader" values={{ goals }} />}
        />
      ),
    )
  }
  if (form.rows.length > 0) {
    cards.push(
      <li
        key="form"
        className="flex w-4/5 max-w-sm shrink-0 snap-start @xl/pulse:w-auto @xl/pulse:max-w-none"
      >
        <StageCard className="flex flex-1 flex-col gap-3" data-testid="pulse-form">
          <p className="font-teletext text-lg tracking-widest text-volt uppercase">
            <FormattedMessage id="home.pulse.form.kicker" />
          </p>
          <ul className="flex flex-col gap-2">
            {form.rows.map((row) => (
              <li key={row.playerId} className="flex items-center gap-2 text-sm">
                <Faces ids={[row.playerId]} players={players} />
                <span className="min-w-0 flex-1 truncate">
                  <Name id={row.playerId} players={players} />
                </span>
                {/* The last results as lettered discs, oldest first, never colour alone. */}
                <span className="flex shrink-0 gap-0.5">
                  {row.form.map((result, index) => (
                    <ResultDisc key={index} result={result} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {form.more === 0 ? null : (
            <p className="mt-auto text-sm text-on-stage-muted">
              <FormattedMessage id="home.pulse.form.more" values={{ count: form.more }} />
            </p>
          )}
        </StageCard>
      </li>,
    )
  }
  if (duo) {
    const { pair } = duo
    cards.push(
      <Story
        key="duo"
        testId="pulse-duo"
        kicker={<FormattedMessage id="home.pulse.duo.kicker" />}
        value={format.percent(recordRate(pair))}
        faces={<Faces ids={pair.players} players={players} />}
        who={
          <>
            <Names ids={pair.players} players={players} />
            <Tied count={duo.tied} />
          </>
        }
        detail={
          <>
            <FormattedMessage id="home.pulse.duo.games" values={{ count: pair.games }} />
            {space}
            <ResultRecord record={countsOf(pair)} />
          </>
        }
      />,
    )
  }
  if (classic) {
    /* Told from whoever leads it, so the score reads as bragging rights. */
    const rivalry =
      classic.rivalry.lost > classic.rivalry.won
        ? {
            ...classic.rivalry,
            players: [classic.rivalry.players[1], classic.rivalry.players[0]] as const,
            won: classic.rivalry.lost,
            lost: classic.rivalry.won,
          }
        : classic.rivalry
    cards.push(
      <Story
        key="classic"
        testId="pulse-classic"
        kicker={<FormattedMessage id="home.pulse.classic.kicker" />}
        value={scoreText({ home: rivalry.won, away: rivalry.lost })}
        faces={<Faces ids={rivalry.players} players={players} />}
        who={
          <>
            <Names ids={rivalry.players} players={players} />
            <Tied count={classic.tied} />
          </>
        }
        detail={
          <FormattedMessage
            id="home.pulse.classic.games"
            values={{ games: rivalry.games, drawn: rivalry.drawn }}
          />
        }
      />,
    )
  }
  if (service) {
    const { link } = service
    cards.push(
      <Story
        key="service"
        testId="pulse-service"
        kicker={<FormattedMessage id="home.pulse.service.kicker" />}
        value={<FormattedMessage id="common.goals" values={{ count: link.goals }} />}
        faces={<Faces ids={[link.assistId, link.scorerId]} players={players} />}
        who={
          <>
            <FormattedMessage
              id="home.pulse.service.text"
              values={{
                assist: <Name id={link.assistId} players={players} />,
                scorer: <Name id={link.scorerId} players={players} />,
              }}
            />
            <Tied count={service.tied} />
          </>
        }
      />,
    )
  }
  const mine = <Mine mine={pulse.mine} players={players} />
  /* A group with nothing played yet keeps the section, which says so. */
  const empty = cards.length === 0 && Object.values(pulse.mine).every((row) => row === undefined)

  return (
    <Section
      title={intl.formatMessage({ id: 'home.pulse.title' })}
      help={intl.formatMessage({ id: 'home.pulse.help' })}
      action={
        <HeaderLinks>
          {/* The duos, the classic and the viewer's rivals, two at a time. */}
          <Link
            to="/app/grupo/$groupId/comparar"
            params={{ groupId }}
            className={headerLinkClass}
            data-testid="home-compare"
          >
            <FormattedMessage id="home.links.compare" />
          </Link>
          <Link
            to="/app/grupo/$groupId/jogadores"
            params={{ groupId }}
            search={{ aba: 'destaques', periodo: 'tudo' }}
            className={headerLinkClass}
            data-testid="pulse-open"
          >
            <FormattedMessage id="home.pulse.open" />
          </Link>
        </HeaderLinks>
      }
    >
      {empty ? (
        <EmptyBlock testId="pulse-empty">
          <FormattedMessage id="home.pulse.empty" />
        </EmptyBlock>
      ) : (
        <div className="@container/pulse">
          {/* A strip to swipe on a phone; a grid wherever two cards fit side by side. */}
          <ul
            className="scroll-strip relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 @xl/pulse:mx-0 @xl/pulse:grid @xl/pulse:grid-cols-2 @xl/pulse:gap-4 @xl/pulse:overflow-visible @xl/pulse:px-0 @xl/pulse:pb-0 @4xl/pulse:grid-cols-3"
            data-testid="pulse"
          >
            {cards}
            {mine}
          </ul>
        </div>
      )}
    </Section>
  )
}
