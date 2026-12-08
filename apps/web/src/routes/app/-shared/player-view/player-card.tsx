import {
  detailValue,
  displayName,
  fieldGroups,
  groupValue,
  type AttributeName,
  type Attributes,
  type Player,
  type SkillScore,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { Flag } from '../country'
import { PlayerAvatar } from '../player-avatar'
import shell from './card-shell.webp'
import { PositionAbbreviation } from '../position-abbreviation'

type Face = { key: string; short: MessageKey; name: MessageKey; value: SkillScore | null }

const keeperFaces = [
  'diving',
  'handling',
  'kicking',
  'reflexes',
  'keeperPositioning',
] as const satisfies readonly AttributeName[]

export function cardFaces(attributes: Attributes, goalkeeper: boolean): readonly Face[] {
  if (goalkeeper) {
    return keeperFaces.map((name) => ({
      key: name,
      short: `attribute.short.${name}`,
      name: `attribute.${name}`,
      value: detailValue(attributes, 'goalkeeping', name),
    }))
  }
  return fieldGroups.map((group) => ({
    key: group,
    short: `attribute.short.${group}`,
    name: `attribute.group.${group}`,
    value: groupValue(attributes, group),
  }))
}

/** The card shows numbers only, never money or trust, which stay in the calm part of the screen. */
export function PlayerCard({
  player,
  score,
  attributes,
}: {
  player: Player
  score: SkillScore | null
  attributes: Attributes
}) {
  const intl = useIntl()
  const format = useFormat()
  const goalkeeper = player.position === 'goalkeeper'
  const faces = cardFaces(attributes, goalkeeper)
  /* The card has one fixed size, so everything sits at fixed spots on the shield. */
  return (
    <figure
      aria-label={intl.formatMessage({ id: 'profile.card' }, { name: displayName(player) })}
      data-testid="player-card"
      className="relative aspect-418/597 w-60 shrink-0 font-shield font-bold text-on-award drop-shadow-lg select-none"
    >
      <img
        src={shell}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute inset-0 size-full"
      />
      <div className="absolute top-11 right-5 size-34">
        <PlayerAvatar
          player={player}
          size="xl"
          shape="square"
          priority="high"
          testId="player-photo"
          className="size-full rounded-none border-0 bg-transparent text-6xl text-on-award mask-b-from-80%"
        />
      </div>
      <div className="absolute top-12 left-6 flex w-14 flex-col items-center">
        <span className="text-5xl leading-none" data-testid="player-card-score">
          <span className="sr-only">
            <FormattedMessage id={score === null ? 'skill.unknown' : 'skill.score'} />
            {space}
          </span>
          <span aria-hidden={score === null || undefined}>{format.score(score)}</span>
        </span>
        <span className="text-lg leading-none uppercase">
          <PositionAbbreviation position={player.position} look="plain" />
        </span>
      </div>
      <dl className="absolute inset-x-0 top-62 flex justify-center">
        {faces.map((face) => (
          <div key={face.key} className="flex w-8 flex-col items-center">
            <dt className="text-xs leading-none uppercase">
              <abbr title={intl.formatMessage({ id: face.name })} className="no-underline">
                <FormattedMessage id={face.short} />
              </abbr>
            </dt>
            <dd className="text-xl leading-tight">{format.score(face.value)}</dd>
          </div>
        ))}
      </dl>
      {player.country === undefined ? null : (
        <Flag code={player.country} className="absolute top-75 left-1/2 w-6 -translate-x-1/2" />
      )}
      <figcaption className="absolute inset-x-8 top-54 truncate text-center text-xl uppercase">
        {displayName(player)}
      </figcaption>
    </figure>
  )
}
