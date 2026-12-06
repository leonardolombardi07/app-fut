import { type LevelOption, type ShootoutStyle } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Menu, MenuItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'

/** What can settle a level game besides ending it. */
type Settling = Exclude<LevelOption, 'end'>

const settlings: readonly Settling[] = ['extraTime', 'goldenGoal', 'shootout']

/**
 * The whistle on a level score (design/match-deciders.md section 3.1): what
 * the rule offers, the first as the main button, the rest beside it, any
 * other way behind "Outra forma", ending level, and back to the game. It
 * takes the place of the goal buttons, in the thumb zone; opening it wrote
 * nothing.
 */
export function LevelPanel({
  options,
  extraTimePlayed,
  kickStyle: style,
  betterPlaced,
  onPick,
  onBack,
}: {
  options: readonly LevelOption[]
  /** Extra time stands already: it is not offered again. */
  extraTimePlayed: boolean
  kickStyle: ShootoutStyle
  /** Under "passa o melhor colocado": who goes through when it ends level. */
  betterPlaced?: string | undefined
  onPick: (option: LevelOption) => void
  onBack: () => void
}) {
  const intl = useIntl()
  const title = intl.formatMessage({ id: 'decider.level.title' })
  const offered = options.filter((option): option is Settling => option !== 'end')
  const others = settlings.filter(
    (option) =>
      !offered.includes(option) && !(extraTimePlayed && option !== 'shootout'),
  )
  const [main, ...rest] = offered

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

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-2xl border-2 border-text p-3"
      data-testid="level-panel"
    >
      <div className="flex items-center gap-1">
        <h3 className="font-display text-3xl leading-none uppercase">{title}</h3>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'decider.level.help' })} />
      </div>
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
        {rest.map((option) => (
          <Button
            key={option}
            variant="secondary"
            size="court"
            className={cn('px-2 @2xl/play:flex-1', rest.length === 1 && 'col-span-2')}
            data-testid={`level-${option}`}
            onClick={() => {
              onPick(option)
            }}
          >
            {label(option)}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-2 @2xl/play:flex-row">
        <Button
          variant="secondary"
          fullWidth
          className="whitespace-normal @2xl/play:flex-1"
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
        <div className="flex items-center justify-between gap-2 @2xl/play:flex-1">
          <Button variant="ghost" data-testid="level-back" onClick={onBack}>
            <FormattedMessage id="decider.back" />
          </Button>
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
    </section>
  )
}
