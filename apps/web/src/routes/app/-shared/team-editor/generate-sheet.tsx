import { useId, type ComponentProps } from 'react'
import { type TeamSetup } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { GuideHelp } from '../skill/attribute-guide/guide-help'
import { Slider } from '@/components/ui/slider'
import { defaultWeights, weightKeys, weightMax, type GenerateWeights } from './generate-weights'
import { SetupChoices } from './setup-choices'

/** Drawn only while open or closing. */
export function GenerateSheet(props: ComponentProps<typeof GenerateSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <GenerateSheetContent {...props} />
    </WhileOpen>
  )
}

function GenerateSheetContent({
  open,
  onOpenChange,
  setups,
  kind,
  onKindChange,
  weights,
  onWeightsChange,
  ties,
  about,
  onGenerate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  setups: readonly TeamSetup[]
  kind: TeamSetup['kind']
  onKindChange: (kind: TeamSetup['kind']) => void
  weights: GenerateWeights
  onWeightsChange: (weights: GenerateWeights) => void
  /** Whether the viewer sees ties: affinities are for organizers only. */
  ties: boolean
  /** Where there is one way only: behind the sheet's "?", in place of the choice. */
  about?: string | undefined
  onGenerate: () => void
}) {
  const intl = useIntl()
  const headingId = useId()
  const shown = weightKeys.filter((key) => ties || key !== 'affinity')
  const changed = shown.some((key) => weights[key] !== defaultWeights[key])
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'teams.generate' })}
      /* The level the teams are balanced on comes from the players' attributes. */
      actions={<GuideHelp look="button" target="purpose" />}
      help={about ?? intl.formatMessage({ id: 'teams.generate.description' })}
      footer={
        <Button fullWidth data-testid="generate-submit" onClick={onGenerate}>
          <FormattedMessage id="teams.generate.submit" />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {about === undefined ? (
          <SetupChoices setups={setups} value={kind} onValueChange={onKindChange} />
        ) : null}
        <div
          role="group"
          aria-labelledby={headingId}
          className="flex flex-col gap-1"
          data-testid="generate-weights"
        >
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h3 id={headingId} className="font-semibold">
              <FormattedMessage id="teams.weights" />
            </h3>
            {changed ? (
              <Button
                variant="ghost"
                size="sm"
                data-testid="generate-weights-reset"
                onClick={() => {
                  /* Only the weights on screen go back: a hidden one keeps what it was. */
                  onWeightsChange({
                    ...defaultWeights,
                    affinity: ties ? defaultWeights.affinity : weights.affinity,
                  })
                }}
              >
                <FormattedMessage id="teams.weights.reset" />
              </Button>
            ) : null}
          </div>
          {shown.map((key) => (
            <Slider
              key={key}
              label={intl.formatMessage({ id: `teams.weights.${key}` })}
              help={intl.formatMessage({ id: `teams.weights.${key}.hint` })}
              size="sm"
              min={0}
              max={weightMax}
              value={weights[key]}
              onValueChange={(value) => {
                onWeightsChange({ ...weights, [key]: value })
              }}
              testId={`generate-weight-${key}`}
            />
          ))}
        </div>
      </div>
    </Sheet>
  )
}
