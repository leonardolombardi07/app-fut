import {
  displayName,
  fullName,
  initials,
  retrospectiveMonths,
  shownPhoto,
  type Player,
  type RetrospectivePresence,
} from '@repo/domain'
import { ArrowDown } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { photoSrcSet, photoUrl, useToday } from '@/lib/data'
import {
  BigNumber,
  Chapter,
  Facts,
  isLongName,
  Kicker,
  Lead,
  Legend,
  Standing,
  type Fact,
} from '../chapter'
import { useGoTo } from '../go-to'
import { useMonths } from '../months'
import { type Standings } from '../places'
import { useStandingWords } from '../standing-words'

export function Cover({
  player,
  groupName,
  year,
  soFar,
}: {
  player: Player
  groupName: string
  year: number
  /** The year is still being played. */
  soFar: boolean
}) {
  const goTo = useGoTo()
  const name = displayName(player)
  return (
    <Chapter id="cover" aside={<Portrait player={player} />}>
      <h1 id="retro-cover" className="flex flex-col gap-3 @3xl/retro:gap-5">
        <span className="retro-rise font-teletext text-2xl leading-none tracking-widest uppercase @3xl/retro:text-4xl">
          <FormattedMessage id="retrospective.cover.kicker" />
        </span>
        <span className="retro-year retro-accent font-stencil tabular-nums">{year}</span>
        <span
          className={cn(
            'retro-rise font-stencil leading-none break-words uppercase',
            isLongName(name) ? 'text-3xl @3xl/retro:text-5xl' : 'text-5xl @3xl/retro:text-7xl',
          )}
        >
          {name}
        </span>
      </h1>
      <Lead>
        <FormattedMessage
          id={soFar ? 'retrospective.cover.soFar' : 'retrospective.cover.whole'}
          values={{ group: groupName }}
        />
      </Lead>
      <div className="retro-rise">
        <button
          type="button"
          data-testid="retro-start"
          onClick={() => {
            goTo(1)
          }}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-volt px-6 font-semibold text-on-volt focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-volt active:scale-95"
        >
          <FormattedMessage id="retrospective.cover.start" />
          <ArrowDown aria-hidden="true" className="size-5" />
        </button>
      </div>
    </Chapter>
  )
}

/** The photo the app would show (never a minor's), else the initials. */
function Portrait({ player }: { player: Player }) {
  const photo = shownPhoto(player, useToday())
  return (
    <div className="retro-photo retro-zoom aspect-square overflow-hidden rounded-3xl border border-stage-line bg-stage-raised shadow-volt @4xl/retro:mx-auto">
      {photo === undefined ? (
        <span
          aria-hidden="true"
          className="retro-word flex size-full items-center justify-center font-stencil text-on-stage-muted uppercase"
        >
          {initials(fullName(player))}
        </span>
      ) : (
        <img
          src={photoUrl(photo)}
          srcSet={photoSrcSet(photo)}
          sizes="(min-width: 56rem) 34vw, 56vw"
          alt=""
          fetchPriority="high"
          className="size-full object-cover"
        />
      )}
    </div>
  )
}

export function Presence({
  presence,
  name,
  standings,
}: {
  presence: RetrospectivePresence
  name: string
  standings: Standings
}) {
  const intl = useIntl()
  const words = useStandingWords()
  const months = useMonths()
  const { peladas, groupPeladas, matchDays, calendar, longestStreak } = presence
  const played = retrospectiveMonths.map(
    (month) => calendar.filter((day) => day.month === month && day.played).length,
  )
  const most = Math.max(...played)
  /* A month that only ties with another is not "the" fullest. */
  const fullest = played.filter((count) => count === most).length === 1 ? played.indexOf(most) : -1
  const facts: Fact[] = []
  if (longestStreak >= 2) {
    facts.push({
      id: 'streak',
      label: intl.formatMessage({ id: 'retrospective.presence.streak' }),
      value: intl.formatMessage(
        { id: 'retrospective.presence.streak.value' },
        { count: longestStreak },
      ),
    })
  }
  if (fullest !== -1 && most >= 2) {
    facts.push({
      id: 'month',
      label: intl.formatMessage({ id: 'retrospective.presence.month' }),
      value: intl.formatMessage(
        { id: 'retrospective.presence.month.value' },
        { month: months.long(fullest), count: most },
      ),
    })
  }
  if (matchDays > 0 && peladas > 0) {
    facts.push({
      id: 'cups',
      label: intl.formatMessage({ id: 'retrospective.presence.cups' }),
      value: intl.formatMessage({ id: 'retrospective.presence.cups.value' }, { count: matchDays }),
    })
  }
  const cupsOnly = peladas === 0
  /* The figure told is their peladas, or with none their days of championship. */
  const counted = cupsOnly ? 'days' : 'sessions'
  return (
    <Chapter
      id="presence"
      tone="raised"
      aside={
        calendar.length === 0 ? undefined : (
          <figure className="retro-rise retro-rise-late flex flex-col gap-5">
            <figcaption className="sr-only">
              <FormattedMessage id="retrospective.presence.calendar" />
            </figcaption>
            <ul className="grid grid-cols-4 gap-4 @4xl/retro:gap-y-8">
              {retrospectiveMonths.map((month) => {
                const days = calendar.filter((day) => day.month === month)
                return (
                  <li key={month} className="flex flex-col gap-2 @4xl/retro:min-h-12">
                    <span className="sr-only">
                      {intl.formatMessage(
                        { id: 'retrospective.presence.calendar.month' },
                        {
                          month: months.long(month),
                          total: days.length,
                          played: played[month] ?? 0,
                        },
                      )}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'font-teletext text-xl leading-none uppercase',
                        days.length === 0 && 'text-on-stage-muted',
                      )}
                    >
                      {months.short(month)}
                    </span>
                    <span aria-hidden="true" className="flex flex-wrap gap-1.5">
                      {days.map((day) => (
                        <span
                          key={day.key}
                          className={cn(
                            'size-3.5 rounded-full @4xl/retro:size-4',
                            day.played ? 'bg-volt' : 'border border-on-stage-muted',
                          )}
                        />
                      ))}
                    </span>
                  </li>
                )
              })}
            </ul>
            <Legend
              items={[
                { mark: 'rounded-full bg-volt', label: 'retrospective.presence.legend.played' },
                ...(calendar.every((day) => day.played)
                  ? []
                  : [
                      {
                        mark: 'rounded-full border border-on-stage-muted',
                        label: 'retrospective.presence.legend.missed' as const,
                        values: { name },
                      },
                    ]),
              ]}
            />
          </figure>
        )
      }
    >
      <Kicker>
        <FormattedMessage id="retrospective.presence.title" />
      </Kicker>
      <BigNumber
        value={intl.formatNumber(cupsOnly ? matchDays : peladas)}
        unit={intl.formatMessage(
          { id: cupsOnly ? 'retrospective.presence.matchDays' : 'retrospective.presence.number' },
          { count: cupsOnly ? matchDays : peladas },
        )}
      />
      <Standing lines={[words.long(counted, standings(counted))]} />
      <Lead>
        {cupsOnly ? (
          <FormattedMessage id="retrospective.presence.lead.competition" />
        ) : (
          <FormattedMessage
            id="retrospective.presence.lead"
            values={{ share: peladas === groupPeladas ? 'all' : 'some', total: groupPeladas }}
          />
        )}
      </Lead>
      <Facts facts={facts} />
    </Chapter>
  )
}
