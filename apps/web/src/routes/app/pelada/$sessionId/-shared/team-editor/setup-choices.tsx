import { type TeamSetup } from '@repo/domain'
import { useId } from 'react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'

/** How the day plays, in plain words: one game with a bench, or a rotation. */
export function SetupChoices({
  setups,
  value,
  onValueChange,
}: {
  setups: readonly TeamSetup[]
  value: TeamSetup['kind']
  onValueChange: (kind: TeamSetup['kind']) => void
}) {
  const name = useId()
  return (
    <fieldset className="grid grid-cols-1 gap-2 md:grid-cols-2">
      <legend className="sr-only">
        <FormattedMessage id="setup.label" />
      </legend>
      {setups.map((setup) => (
        <label
          key={setup.kind}
          data-testid={`setup-${setup.kind}`}
          className={cn(
            'flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-action',
            setup.kind === value ? 'border-text' : 'border-border',
          )}
        >
          <input
            type="radio"
            name={name}
            checked={setup.kind === value}
            onChange={() => {
              onValueChange(setup.kind)
            }}
            className="size-5 shrink-0 accent-action"
          />
          <span>
            <span className="block font-semibold">
              <FormattedMessage id={`setup.${setup.kind}`} />
            </span>
            <span className="block text-sm text-text-muted">
              <FormattedMessage
                id={`setup.${setup.kind}.detail`}
                values={{
                  teams: setup.teamCount,
                  size: setup.size,
                  bench: setup.bench,
                  waiting: setup.waiting,
                }}
              />
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
