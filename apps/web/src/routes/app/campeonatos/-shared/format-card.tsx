import { type PresetFit, type PresetId } from '@repo/domain'
import { Check } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { FormatPreview } from '@/lib/competition/format-preview'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

/**
 * One format in the gallery: its shape, its name and what it means for this
 * many teams. What the format is sits behind a "?" beside the card, never
 * inside the radio itself. A format that does not fit says why and cannot be
 * chosen.
 */
export function FormatCard({
  preset,
  fit,
  teams,
  selected,
  onSelect,
}: {
  preset: PresetId
  fit: PresetFit
  teams: number
  selected: boolean
  onSelect: () => void
}) {
  const intl = useIntl()
  const name = intl.formatMessage({ id: `preset.${preset}.name` })
  return (
    <div className="relative flex">
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        disabled={!fit.fits}
        data-testid={`preset-${preset}`}
        onClick={onSelect}
        className={cn(
          'flex min-h-32 w-full flex-col gap-2 rounded-2xl border-2 p-4 pr-12 text-left transition-colors',
          selected ? 'border-text' : 'border-border hover:border-text-muted',
          !fit.fits && 'cursor-not-allowed opacity-50',
        )}
      >
        <span className="flex items-center gap-3">
          {fit.fits ? <FormatPreview stages={fit.stages} teams={teams} /> : null}
          <span className="min-w-0 flex-1 font-semibold">
            <FormattedMessage id={`preset.${preset}.name`} />
          </span>
          {selected ? <Check aria-hidden="true" className="size-5 shrink-0" /> : null}
        </span>
        <span className="mt-auto text-sm font-semibold">
          {fit.fits ? (
            <>
              <FormattedMessage
                id="championship.new.estimate"
                values={{ games: fit.estimate.games, dates: fit.estimate.dates }}
              />
              {fit.estimate.byes > 0 ? (
                <span className="font-normal text-text-muted">
                  {space}
                  <FormattedMessage
                    id="championship.new.byes"
                    values={{ count: fit.estimate.byes }}
                  />
                </span>
              ) : null}
              {fit.estimate.groups.length > 0 ? (
                <span className="font-normal text-text-muted">
                  {space}
                  {Math.min(...fit.estimate.groups) === Math.max(...fit.estimate.groups) ? (
                    <FormattedMessage
                      id="championship.new.groups.equal"
                      values={{
                        count: fit.estimate.groups.length,
                        size: Math.min(...fit.estimate.groups),
                      }}
                    />
                  ) : (
                    <FormattedMessage
                      id="championship.new.groups"
                      values={{
                        count: fit.estimate.groups.length,
                        smallest: Math.min(...fit.estimate.groups),
                        largest: Math.max(...fit.estimate.groups),
                      }}
                    />
                  )}
                </span>
              ) : null}
            </>
          ) : (
            <span className="text-danger">
              <FormattedMessage id={`misfit.${fit.misfit.kind}`} values={misfitValues(fit)} />
            </span>
          )}
        </span>
      </button>
      <span className="absolute top-3 right-3 inline-flex size-8 items-center justify-center">
        <FieldHelp label={name} help={intl.formatMessage({ id: `preset.${preset}.description` })} />
      </span>
    </div>
  )
}

function misfitValues(fit: Extract<PresetFit, { fits: false }>): Record<string, number> {
  const { misfit } = fit
  if (misfit.kind === 'tooFew') return { count: misfit.min }
  if (misfit.kind === 'tooMany') return { count: misfit.max }
  return {}
}
