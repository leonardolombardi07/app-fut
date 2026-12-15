import {
  displayName,
  recordRate,
  resultPoints,
  type Player,
  type PlayerId,
  type Retrospective,
  type StoryRecord,
} from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { PlayerAvatar } from '../../../../../-shared/player-avatar'
import { Chapter, Kicker, Lead } from '../chapter'

type Players = ReadonlyMap<PlayerId, Player>

/** How many of several equals are named; the rest are counted. */
const named = 3

type Bond = { id: string; label: string; ids: readonly PlayerId[]; detail: string }

function Bonds({ bonds, players }: { bonds: readonly Bond[]; players: Players }) {
  const intl = useIntl()
  return (
    <ul className="grid grid-cols-1 gap-x-12 gap-y-6 @3xl/retro:grid-cols-2 @3xl/retro:gap-y-12">
      {bonds.map((bond) => {
        const people = bond.ids.flatMap((id) => {
          const player = players.get(id)
          return player === undefined ? [] : [player]
        })
        const shown = people.slice(0, named)
        const names = intl.formatList(shown.map(displayName), { type: 'conjunction' })
        const rest = people.length - shown.length
        return (
          <li
            key={bond.id}
            data-testid={`retro-bond-${bond.id}`}
            className="retro-rise flex min-w-0 items-center gap-4 @3xl/retro:gap-6"
          >
            {/* The names beside them say who it is. */}
            <span aria-hidden="true" className="flex shrink-0 -space-x-8 @3xl/retro:-space-x-10">
              {shown.map((player) => (
                <PlayerAvatar
                  key={player.id}
                  player={player}
                  size="lg"
                  zoomable={false}
                  className="border-2 border-stage-line @3xl/retro:size-28 @3xl/retro:text-4xl"
                />
              ))}
            </span>
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className="retro-accent font-teletext text-xl leading-none tracking-wider uppercase">
                {bond.label}
              </span>
              <span className="font-stencil text-3xl leading-none break-words uppercase @3xl/retro:text-5xl">
                {rest === 0
                  ? names
                  : intl.formatMessage(
                      { id: 'retrospective.people.more' },
                      { names: shown.map(displayName).join(', '), count: rest },
                    )}
              </span>
              <span className="retro-quiet text-sm @3xl/retro:text-lg">{bond.detail}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function idsOf(rows: readonly StoryRecord[]): PlayerId[] {
  return rows.map((row) => row.playerId)
}

export function Partners({
  partners,
  players,
}: {
  partners: NonNullable<Retrospective['partners']>
  players: Players
}) {
  const intl = useIntl()
  const format = useFormat()
  const [closest] = partners.closestPartners
  const [best] = partners.bestPartners
  const [feeder] = partners.feeders
  const [target] = partners.targets
  const bonds: Bond[] = []
  if (closest !== undefined) {
    bonds.push({
      id: 'closest',
      label: intl.formatMessage({ id: 'retrospective.partners.closest' }),
      ids: idsOf(partners.closestPartners),
      detail: intl.formatMessage(
        { id: 'retrospective.partners.closest.detail' },
        { games: closest.games },
      ),
    })
  }
  if (best !== undefined) {
    const rate = recordRate({ games: best.games, points: best.won * resultPoints.won + best.drawn })
    bonds.push({
      id: 'best',
      label: intl.formatMessage({ id: 'retrospective.partners.best' }),
      ids: idsOf(partners.bestPartners),
      detail: intl.formatMessage(
        { id: 'retrospective.partners.best.detail' },
        { rate: format.percent(rate), games: best.games },
      ),
    })
  }
  if (feeder !== undefined) {
    bonds.push({
      id: 'feeder',
      label: intl.formatMessage({ id: 'retrospective.partners.feeder' }),
      ids: partners.feeders.map((link) => link.assistId),
      detail: intl.formatMessage(
        { id: 'retrospective.partners.feeder.detail' },
        { goals: feeder.goals },
      ),
    })
  }
  if (target !== undefined) {
    bonds.push({
      id: 'target',
      label: intl.formatMessage({ id: 'retrospective.partners.target' }),
      ids: partners.targets.map((link) => link.scorerId),
      detail: intl.formatMessage(
        { id: 'retrospective.partners.target.detail' },
        { goals: target.goals },
      ),
    })
  }
  return (
    <Chapter id="partners">
      <Kicker>
        <FormattedMessage id="retrospective.partners.kicker" />
      </Kicker>
      <Lead>
        <FormattedMessage id="retrospective.partners.lead" />
      </Lead>
      <Bonds bonds={bonds} players={players} />
    </Chapter>
  )
}

export function Rivals({
  rivals,
  players,
}: {
  rivals: NonNullable<Retrospective['rivals']>
  players: Players
}) {
  const intl = useIntl()
  const [nemesis] = rivals.nemeses
  const [victim] = rivals.victims
  const bonds: Bond[] = []
  if (nemesis !== undefined) {
    bonds.push({
      id: 'nemesis',
      label: intl.formatMessage({ id: 'retrospective.rivals.nemesis' }),
      ids: idsOf(rivals.nemeses),
      detail: intl.formatMessage(
        { id: 'retrospective.rivals.nemesis.detail' },
        { lost: nemesis.lost, games: nemesis.games },
      ),
    })
  }
  if (victim !== undefined) {
    bonds.push({
      id: 'victim',
      label: intl.formatMessage({ id: 'retrospective.rivals.victim' }),
      ids: idsOf(rivals.victims),
      detail: intl.formatMessage(
        { id: 'retrospective.rivals.victim.detail' },
        { won: victim.won, games: victim.games },
      ),
    })
  }
  return (
    <Chapter id="rivals" tone="raised">
      <Kicker>
        <FormattedMessage id="retrospective.rivals.kicker" />
      </Kicker>
      <Lead>
        <FormattedMessage id="retrospective.rivals.lead" />
      </Lead>
      <Bonds bonds={bonds} players={players} />
    </Chapter>
  )
}
