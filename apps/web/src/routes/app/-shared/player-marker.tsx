import {
  initials,
  shownPhoto,
  type CardColour,
  type Performance,
  type PerformanceBand,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { ArrowDown, ArrowUp, Footprints, Volleyball } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { CardMark } from '@/components/ui/card-mark'
import { teamSurface } from '@/components/ui/team-badge'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { photoSrcSet, photoUrl } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { space, unknownValue } from '@/lib/punctuation'
import { Flag } from './country'
import { useLineupFaces } from './lens/lineup-faces'
import { type Lens, type LensValue, isAttributeLens } from './lens/lens'
import { type SquadPlayer } from './use-squad'

const bands: Record<PerformanceBand, string> = {
  high: 'bg-band-high text-on-band',
  middle: 'bg-band-middle text-on-band',
  low: 'bg-band-low text-on-band',
}

function lensName(lens: Lens): MessageKey {
  return isAttributeLens(lens) ? `attribute.group.${lens}` : `lens.${lens}`
}

/** The pill under an avatar: the lens's value, and for a screen reader also what it is. */
function ValuePill({ lens, value }: { lens: Lens; value: LensValue }) {
  const intl = useIntl()
  const format = useFormat()
  let shown: ReactNode
  let spoken: string | undefined
  switch (value.kind) {
    case 'performance':
      shown = format.average(value.value)
      break
    case 'number':
      shown = format.score(value.value)
      if (value.value === null) spoken = intl.formatMessage({ id: 'lens.unknown' })
      break
    case 'country':
      if (value.code === null) {
        shown = unknownValue
        spoken = intl.formatMessage({ id: 'lens.unknown' })
      } else {
        shown = (
          <>
            <Flag code={value.code} />
            {value.code}
          </>
        )
        spoken = intl.formatDisplayName(value.code, { type: 'region' }) ?? value.code
      }
      break
    case 'position':
      shown = <FormattedMessage id={`position.short.${value.position}`} />
      spoken = intl.formatMessage({ id: `position.${value.position}` })
  }
  return (
    <span
      data-testid="marker-value"
      className={cn(
        'absolute -bottom-2 left-1/2 flex min-w-8 -translate-x-1/2 items-center justify-center gap-1 rounded-full px-1.5 text-xs font-bold whitespace-nowrap',
        value.kind === 'performance' ? bands[value.band] : 'bg-kit-white text-on-kit-white',
      )}
    >
      <span className="sr-only">
        <FormattedMessage id={lensName(lens)} />
        {space}
        {spoken}
      </span>
      <span
        aria-hidden={spoken === undefined ? undefined : true}
        className="flex items-center gap-1"
      >
        {shown}
      </span>
    </span>
  )
}

const cardSeverity: readonly CardColour[] = ['red', 'blue', 'yellow', 'green', 'white']

const badgeClass =
  'flex h-4 min-w-4 items-center justify-center rounded-full bg-kit-white px-0.5 text-xs leading-none font-bold text-on-kit-white'

/** What happened to someone in the match, around their avatar. */
function MatchBadges({ performance }: { performance: Performance }) {
  const { goals, assists, ownGoals, cards, cameIn, wentOut } = performance
  /* The card that says most: a red over a group's blue, over a yellow. */
  const shownCard = cardSeverity.find((colour) => cards[colour] > 0)
  return (
    <>
      <span className="absolute -top-1.5 -right-3 flex flex-col items-start gap-0.5">
        {goals === 0 ? null : (
          <span className={badgeClass}>
            <Volleyball aria-hidden="true" className="size-3" />
            {goals > 1 ? <span aria-hidden="true">{goals}</span> : null}
            <span className="sr-only">
              <FormattedMessage id="marker.goals" values={{ count: goals }} />
            </span>
          </span>
        )}
        {ownGoals === 0 ? null : (
          <span className={badgeClass}>
            <Volleyball aria-hidden="true" className="size-3 text-danger" />
            {ownGoals > 1 ? <span aria-hidden="true">{ownGoals}</span> : null}
            <span className="sr-only">
              <FormattedMessage id="event.ownGoal" />
            </span>
          </span>
        )}
        {assists === 0 ? null : (
          <span className={badgeClass}>
            <Footprints aria-hidden="true" className="size-3" />
            {assists > 1 ? <span aria-hidden="true">{assists}</span> : null}
            <span className="sr-only">
              <FormattedMessage id="marker.assists" values={{ count: assists }} />
            </span>
          </span>
        )}
      </span>
      <span className="absolute -top-1.5 -left-3 flex flex-col items-end gap-0.5">
        {shownCard === undefined ? null : (
          <span className="flex">
            <CardMark colour={shownCard} />
            <span className="sr-only">
              <FormattedMessage id="event.card.named" values={{ card: shownCard }} />
            </span>
          </span>
        )}
        {cameIn ? (
          <span className={cn(badgeClass, 'bg-kit-green text-on-kit-green')}>
            <ArrowUp aria-hidden="true" className="size-3" />
            <span className="sr-only">
              <FormattedMessage id="marker.in" />
            </span>
          </span>
        ) : null}
        {wentOut ? (
          <span className={cn(badgeClass, 'bg-kit-red text-on-kit-red')}>
            <ArrowDown aria-hidden="true" className="size-3" />
            <span className="sr-only">
              <FormattedMessage id="marker.out" />
            </span>
          </span>
        ) : null}
      </span>
    </>
  )
}

/**
 * A player as drawn on a pitch or a bench: their avatar in the team's colours,
 * the lens's value over its edge and the name below. It takes the text colour
 * of what it stands on. The avatar holds their initials, or their face when
 * this device asks for faces and they have a photo; the team's colour then
 * stays as its rim, and the mark keeps its size.
 */
export function PlayerMarker({
  person,
  colours,
  lens,
  value,
  performance,
  mark,
}: {
  person: SquadPlayer
  /** The team's colours, primary first. Absent while they wait for a team, or for a team without colours. */
  colours?: readonly string[] | undefined
  lens: Lens
  value: LensValue
  performance?: Performance | undefined
  /** Beside the name, e.g. how they relate to who is selected. */
  mark?: ReactNode
}) {
  const faces = useLineupFaces()
  const photo = faces ? shownPhoto(person.player) : undefined
  return (
    <span className="flex w-full max-w-24 min-w-0 flex-col items-center gap-2.5">
      <span className="relative">
        <TeamPaint colours={colours}>
          <Avatar
            initials={initials(person.name)}
            src={photo === undefined ? undefined : photoUrl(photo)}
            srcSet={photo === undefined ? undefined : photoSrcSet(photo)}
            className={cn(
              'size-11 border-2',
              colours !== undefined && teamSurface,
              photo !== undefined && 'painted:border-team',
            )}
          />
        </TeamPaint>
        {performance ? <MatchBadges performance={performance} /> : null}
        <ValuePill lens={lens} value={value} />
      </span>
      <span className="flex max-w-full items-center gap-1">
        <span className="truncate text-xs font-semibold">{person.name}</span>
        {mark}
      </span>
    </span>
  )
}
