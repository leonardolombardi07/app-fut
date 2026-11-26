import { type PresetFit, type PresetId } from '@repo/domain'
import { Check } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { FormatPreview } from '@/lib/competition/format-preview'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

/**
 * One format in the gallery: its shape, what it is, and what it means for
 * this many teams. A format that does not fit says why and cannot be chosen.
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
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={!fit.fits}
      data-testid={`preset-${preset}`}
      onClick={onSelect}
      className={cn(
        'flex min-h-32 flex-col gap-2 rounded-2xl border-2 p-4 text-left transition-colors',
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
      <span className="text-sm text-text-muted">
        <FormattedMessage id={`preset.${preset}.description`} />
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
  )
}

function misfitValues(fit: Extract<PresetFit, { fits: false }>): Record<string, number> {
  const { misfit } = fit
  if (misfit.kind === 'tooFew') return { count: misfit.min }
  if (misfit.kind === 'tooMany') return { count: misfit.max }
  return {}
}
