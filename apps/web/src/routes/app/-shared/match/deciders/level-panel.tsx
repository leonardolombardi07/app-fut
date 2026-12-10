import { type LevelOption, type ShootoutStyle } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Menu, MenuItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'

type Settling = Exclude<LevelOption, 'end'>

const settlings: readonly Settling[] = ['extraTime', 'goldenGoal', 'shootout']

/**
 * The whistle on a level score (architecture.md section 11, "A level game: extra time, shoot-outs, golden goal"). Where ending
 * level comes first (a pelada whose draw rule settles nothing on the pitch)
 * it is the main button. Opening it wrote nothing.
 */
export function LevelPanel({
  options,
  extraTimePlayed,
  kickStyle: style,
  betterPlaced,
  note,
  onPick,
  onBack,
}: {
  options: readonly LevelOption[]
  /** Extra time stands already: it is not offered again. */
  extraTimePlayed: boolean
  kickStyle: ShootoutStyle
  /** Under "passa o melhor colocado": who goes through when it ends level. */
  betterPlaced?: string | undefined
  /** What ending level does, such as who leaves a pelada's pitch. */
  note?: ReactNode
  onPick: (option: LevelOption) => void
  onBack: () => void
}) {
  const intl = useIntl()
  const title = intl.formatMessage({ id: 'decider.level.title' })
  const offered = options.filter((option): option is Settling => option !== 'end')
  const others = settlings.filter(
    (option) => !offered.includes(option) && !(extraTimePlayed && option !== 'shootout'),
  )
  const endFirst = options[0] === 'end'
  const main = endFirst ? undefined : offered[0]
  const rest = endFirst ? offered : offered.slice(1)

  function label(option: Settling): string {
    switch (option) {
      case 'extraTime':
        return intl.formatMessage({ id: 'decider.option.extraTime' })
      case 'goldenGoal':
        return intl.formatMessage({ id: 'decider.option.goldenGoal' })
      case 'shootout':
        return intl.formatMessage({ id: 'decider.option.shootout' }, { style })
    }
  }

  const end = (
    <Button
      variant={endFirst ? 'primary' : 'secondary'}
      size={endFirst ? 'court' : 'base'}
      fullWidth
      className={cn('whitespace-normal', !endFirst && '@2xl/play:flex-1')}
      data-testid="level-end"
      onClick={() => {
        onPick('end')
      }}
    >
      {betterPlaced === undefined ? (
        <FormattedMessage id="decider.option.end" />
      ) : (
        <FormattedMessage id="decider.option.endBetter" values={{ team: betterPlaced }} />
      )}
    </Button>
  )
  const back = (
    <Button variant="ghost" data-testid="level-back" onClick={onBack}>
      <FormattedMessage id="decider.back" />
    </Button>
  )

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-2xl border-2 border-text p-3"
      data-testid="level-panel"
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1">
          <h3 className="font-display text-3xl leading-none uppercase">{title}</h3>
          <FieldHelp label={title} help={intl.formatMessage({ id: 'decider.level.help' })} />
        </div>
        {note === undefined || note === null ? null : (
          <p className="font-semibold" data-testid="level-note">
            {note}
          </p>
        )}
      </div>
      {endFirst ? end : null}
      <div className="grid grid-cols-2 gap-2 @2xl/play:flex">
        {main === undefined ? null : (
          <Button
            size="court"
            className="col-span-2 @2xl/play:flex-1"
            data-testid={`level-${main}`}
            onClick={() => {
              onPick(main)
            }}
          >
            {label(main)}
          </Button>
        )}
        {rest.map((option, index) => (
          <Button
            key={option}
            variant="secondary"
            size="court"
            className={cn(
              'px-2 @2xl/play:flex-1',
              /* An odd one out takes the whole row instead of leaving a hole. */
              rest.length % 2 === 1 && index === rest.length - 1 && 'col-span-2',
            )}
            data-testid={`level-${option}`}
            onClick={() => {
              onPick(option)
            }}
          >
            {label(option)}
          </Button>
        ))}
      </div>
      {endFirst && others.length === 0 ? (
        <div className="flex justify-center">{back}</div>
      ) : (
        <div className="flex flex-col gap-2 @2xl/play:flex-row">
          {endFirst ? null : end}
          <div className="flex items-center justify-between gap-2 @2xl/play:flex-1">
            {back}
            {others.length === 0 ? null : (
              <Menu
                trigger={
                  <Button variant="ghost" data-testid="level-other">
                    <FormattedMessage id="decider.option.other" />
                    <ChevronDown aria-hidden="true" className="size-4" />
                  </Button>
                }
              >
                {others.map((option) => (
                  <MenuItem
                    key={option}
                    testId={`level-other-${option}`}
                    onSelect={() => {
                      onPick(option)
                    }}
                  >
                    {label(option)}
                  </MenuItem>
                ))}
              </Menu>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
