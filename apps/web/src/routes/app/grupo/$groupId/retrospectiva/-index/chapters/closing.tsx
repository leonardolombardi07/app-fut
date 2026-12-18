import {
  displayName,
  type GroupId,
  type Player,
  type PlayerId,
  type Retrospective,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { RotateCcw } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { useMetricFormat } from '../../../../../-shared/stats/metric-format'
import { PosterShare, posterFace } from '../../../../../-shared/stats/poster-share'
import { Chapter, isLongName, Kicker, Lead } from '../chapter'
import { useDayWords } from '../day-words'
import { useGoTo } from '../go-to'
import { metricOf, styleOf, type Place, type StandingId, type Standings } from '../places'
import { useStandingWords } from '../standing-words'

export function YearStyle({ places }: { places: readonly Place[] }) {
  const intl = useIntl()
  const metricFormat = useMetricFormat()
  const { style, from } = styleOf(places)
  return (
    <Chapter
      id="style"
      tone="volt"
      aside={
        places.length === 0 ? undefined : (
          <section className="flex flex-col gap-3">
            <h3 className="retro-rise font-teletext text-xl leading-none tracking-wider uppercase @3xl/retro:text-2xl">
              <FormattedMessage id="retrospective.style.places" />
            </h3>
            <ol className="flex flex-col">
              {places.map((place) => (
                <li
                  key={place.id}
                  className="retro-rise flex items-center gap-4 border-b-2 border-on-volt py-2 last:border-b-0 @3xl/retro:gap-6 @3xl/retro:py-4"
                >
                  <span className="w-14 shrink-0 font-stencil text-4xl leading-none tabular-nums @3xl/retro:w-24 @3xl/retro:text-7xl">
                    <FormattedMessage
                      id="retrospective.style.place"
                      values={{ place: place.place }}
                    />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-lg leading-tight font-semibold @3xl/retro:text-2xl">
                      {intl.formatMessage({ id: metricOf(place).label })}
                    </span>
                    <span className="text-sm">
                      <FormattedMessage
                        id="retrospective.style.place.of"
                        values={{ total: place.of }}
                      />
                    </span>
                  </span>
                  <span className="shrink-0 font-teletext text-2xl leading-none tabular-nums @3xl/retro:text-4xl">
                    {metricFormat(metricOf(place), place.value)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )
      }
    >
      <Kicker>
        <FormattedMessage id="retrospective.style.kicker" />
      </Kicker>
      <p className="retro-word retro-word-beside retro-zoom font-stencil break-words uppercase">
        <FormattedMessage id={`retrospective.style.${style}`} />
      </p>
      <Lead>
        {from === undefined ? (
          <FormattedMessage id="retrospective.style.why.squad" />
        ) : (
          <FormattedMessage
            id="retrospective.style.why"
            values={{
              place: from.place,
              metric: intl.formatMessage({ id: metricOf(from).label }),
            }}
          />
        )}
      </Lead>
    </Chapter>
  )
}

export function Closing({
  story,
  places,
  standings,
  player,
  players,
  groupId,
  groupName,
  year,
  soFar,
}: {
  story: Retrospective
  places: readonly Place[]
  standings: Standings
  player: Player
  players: ReadonlyMap<PlayerId, Player>
  groupId: GroupId
  groupName: string
  year: number
  soFar: boolean
}) {
  const goTo = useGoTo()
  const intl = useIntl()
  const format = useFormat()
  const dayWords = useDayWords()
  const words = useStandingWords()
  const { row, results, partners, bestDay } = story
  const name = displayName(player)
  /* With no lineup all year their games are not known, which is not zero. */
  const values = [
    { id: 'days', value: intl.formatNumber(row.days), ranked: 'days' },
    {
      id: 'games',
      value: results === undefined ? unknownValue : intl.formatNumber(row.games),
      ranked: 'games',
    },
    {
      id: 'wins',
      value: results === undefined ? unknownValue : intl.formatNumber(row.won),
      ranked: 'won',
    },
    { id: 'goals', value: intl.formatNumber(row.goals), ranked: 'goals' },
    { id: 'assists', value: intl.formatNumber(row.assists), ranked: 'assists' },
    {
      id: 'rate',
      value: results === undefined ? unknownValue : format.percent(results.rate),
      ranked: 'pointsRate',
    },
  ] as const satisfies readonly { id: string; value: string; ranked: StandingId }[]
  /* Each tile's place, short: the share card draws it under the number too. */
  const tiles = values.map(({ id, value, ranked }) => ({
    id,
    value,
    label: intl.formatMessage({ id: `retrospective.closing.${id}` }),
    note: words.short(standings(ranked)),
  }))
  const partner = partners?.closestPartners
    .slice(0, 2)
    .flatMap((each) => {
      const other = players.get(each.playerId)
      return other === undefined ? [] : [displayName(other)]
    })
    .join(dot)
  const facts = [
    {
      label: intl.formatMessage({ id: 'retrospective.closing.style' }),
      value: intl.formatMessage({ id: `retrospective.style.${styleOf(places).style}` }),
    },
    ...(partner === undefined || partner === ''
      ? []
      : [
          {
            label: intl.formatMessage({ id: 'retrospective.closing.partner' }),
            value: partner,
          },
        ]),
    ...(bestDay === undefined
      ? []
      : [
          {
            label: intl.formatMessage({ id: 'retrospective.closing.bestDay' }),
            value: dayWords(bestDay.day).date,
          },
        ]),
  ]
  const title = intl.formatMessage({ id: 'retrospective.title' }, { year: String(year) })
  const period = soFar
    ? intl.formatMessage({ id: 'retrospective.closing.kicker.soFar' }, { year: String(year) })
    : String(year)
  const query = new URLSearchParams({ jogador: player.id, ano: String(year) })
  const linkClass =
    'inline-flex min-h-11 items-center gap-2 rounded-full border border-on-stage-muted px-4 text-sm font-semibold hover:border-volt focus-visible:outline-2 focus-visible:outline-volt'
  return (
    <Chapter
      id="closing"
      aside={
        <div className="flex flex-col gap-6">
          <dl className="retro-rise grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-stage-line bg-stage-line">
            {tiles.map((tile) => (
              <div
                key={tile.id}
                className="flex min-w-0 flex-col gap-2 bg-stage p-3 @3xl/retro:p-5"
              >
                <dt className="truncate font-teletext text-base leading-none text-on-stage-muted uppercase @3xl/retro:text-xl">
                  {tile.id === 'rate' ? (
                    <>
                      <span aria-hidden="true" className="@3xl/retro:hidden">
                        <FormattedMessage id="retrospective.closing.rate.short" />
                      </span>
                      <span className="@max-3xl/retro:sr-only">{tile.label}</span>
                    </>
                  ) : (
                    tile.label
                  )}
                </dt>
                <dd className="font-stencil text-4xl leading-none text-volt tabular-nums @3xl/retro:text-7xl">
                  {tile.value}
                </dd>
                {tile.note === '' ? null : (
                  <dd className="truncate font-teletext text-sm leading-none tracking-wider text-on-stage-muted uppercase @3xl/retro:text-lg">
                    {tile.note}
                  </dd>
                )}
              </div>
            ))}
          </dl>
          <dl className="retro-rise flex flex-col gap-3">
            {facts.map((fact) => (
              <div key={fact.label} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <dt className="font-teletext text-lg leading-none text-on-stage-muted uppercase">
                  {fact.label}
                </dt>
                <dd className="text-lg font-semibold">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      }
    >
      <Kicker>
        <FormattedMessage
          id={soFar ? 'retrospective.closing.kicker.soFar' : 'retrospective.closing.kicker'}
          values={{ year: String(year) }}
        />
      </Kicker>
      <p
        className={cn(
          'retro-zoom font-stencil break-words uppercase',
          isLongName(name)
            ? 'text-3xl leading-none @3xl/retro:text-5xl'
            : 'retro-word retro-word-beside',
        )}
      >
        {name}
      </p>
      <div className="retro-rise flex flex-wrap items-center gap-3">
        <PosterShare
          testId="retro-share"
          fileName={`retrospectiva-${String(year)}`}
          text={intl.formatMessage(
            { id: 'retrospective.closing.share' },
            { year: String(year), name, group: groupName },
          )}
          url={absoluteUrl(`/app/grupo/${groupId}/retrospectiva?${query.toString()}`)}
          poster={() => ({
            kind: 'summary',
            face: posterFace(player),
            group: groupName,
            period,
            app: intl.formatMessage({ id: 'app.name' }),
            title,
            name,
            tiles,
            facts,
          })}
        />
        <button
          type="button"
          data-testid="retro-again"
          onClick={() => {
            goTo(0)
          }}
          className={linkClass}
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          <FormattedMessage id="retrospective.closing.again" />
        </button>
        <Link to="/app/jogador/$playerId" params={{ playerId: player.id }} className={linkClass}>
          <FormattedMessage id="retrospective.closing.profile" />
        </Link>
        <Link
          to="/app/grupo/$groupId/jogadores"
          params={{ groupId }}
          search={{ aba: 'rankings', periodo: String(year) }}
          className={linkClass}
        >
          <FormattedMessage id="retrospective.closing.rankings" />
        </Link>
      </div>
    </Chapter>
  )
}
