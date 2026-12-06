import { displayName, type GroupId, type Player, type PlayerId, type Tie } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { useTies } from '@/lib/data'
import { Section } from '../../../-shared/screen'
import { Faces } from '../../../-shared/stats/faces'
import { headerLinkClass } from './header-links'

/** As many pairs as a glance takes in; the rest are a press away. */
const shownPairs = 4

type Pair = { key: string; a: Player; b: Player; kind: Tie['kind'] }

/**
 * The organizers' affinities, in a section of their own: how many pairs play
 * together or apart, and the first few by face, so the home says what the
 * team draw will take into account. Organizers only (`ties.view`): the caller
 * gates it.
 */
export function AffinitySection({
  groupId,
  players,
  members,
}: {
  groupId: GroupId
  players: ReadonlyMap<PlayerId, Player>
  /** Who is in the group now: a tie with someone who left stays unseen. */
  members: ReadonlySet<PlayerId>
}) {
  const intl = useIntl()
  const ties = useTies(groupId)
  const pairs = useMemo(() => {
    const order = { together: 0, apart: 1 } as const
    return ties
      .flatMap((tie): Pair[] => {
        const a = players.get(tie.a)
        const b = players.get(tie.b)
        if (a === undefined || b === undefined || !members.has(a.id) || !members.has(b.id)) {
          return []
        }
        return [{ key: `${tie.a}:${tie.b}`, a, b, kind: tie.kind }]
      })
      .sort(
        (x, y) =>
          order[x.kind] - order[y.kind] ||
          displayName(x.a).localeCompare(displayName(y.a), 'pt-BR'),
      )
  }, [ties, players, members])
  const together = pairs.filter((pair) => pair.kind === 'together').length
  const apart = pairs.length - together

  return (
    <Section
      title={intl.formatMessage({ id: 'home.affinity.title' })}
      help={intl.formatMessage({ id: 'home.affinity.help' })}
      action={
        <Link
          to="/app/grupo/$groupId/jogadores"
          params={{ groupId }}
          search={{ aba: 'afinidade' }}
          className={headerLinkClass}
          data-testid="home-affinity"
        >
          <FormattedMessage
            id={pairs.length === 0 ? 'home.affinity.start' : 'home.affinity.open'}
          />
        </Link>
      }
    >
      {pairs.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="home.affinity.empty" />
        </p>
      ) : (
        <div className="flex flex-col gap-2" data-testid="home-affinity-pairs">
          <p className="text-sm text-text-muted">
            <FormattedMessage id="home.affinity.counts" values={{ together, apart }} />
          </p>
          <ul className="divide-y divide-border">
            {pairs.slice(0, shownPairs).map((pair) => (
              <li key={pair.key} className="flex min-h-12 items-center gap-3 py-1">
                <Faces ids={[pair.a.id, pair.b.id]} players={players} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  <FormattedMessage
                    id="home.affinity.pair"
                    values={{ a: displayName(pair.a), b: displayName(pair.b) }}
                  />
                </span>
                <Badge tone={pair.kind === 'together' ? 'positive' : 'neutral'}>
                  <FormattedMessage
                    id={pair.kind === 'together' ? 'home.affinity.together' : 'home.affinity.apart'}
                  />
                </Badge>
              </li>
            ))}
          </ul>
          {pairs.length > shownPairs ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="home.affinity.more"
                values={{ count: pairs.length - shownPairs }}
              />
            </p>
          ) : null}
        </div>
      )}
    </Section>
  )
}
