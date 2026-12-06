import { type ComponentProps } from 'react'
import { type TeamSetup } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { SetupChoices } from './setup-choices'
import { friendships, type Friendship } from './suggest-teams'

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function GenerateSheet(props: ComponentProps<typeof GenerateSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <GenerateSheetContent {...props} />
    </WhileOpen>
  )
}

/** Auto-balance, as a starting point: how the teams play and what friendship is worth. */
function GenerateSheetContent({
  open,
  onOpenChange,
  setups,
  kind,
  onKindChange,
  friendship,
  onFriendshipChange,
  about,
  onGenerate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  setups: readonly TeamSetup[]
  kind: TeamSetup['kind']
  onKindChange: (kind: TeamSetup['kind']) => void
  friendship: Friendship
  onFriendshipChange: (friendship: Friendship) => void
  /**
   * Where there is one way only, how the teams are made: behind the sheet's
   * "?", in place of the choice of how the day plays.
   */
  about?: string | undefined
  onGenerate: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'teams.generate' })}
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
        <Segmented
          label={intl.formatMessage({ id: 'teams.friendship' })}
          showLabel
          help={intl.formatMessage({ id: `teams.friendship.${friendship}.hint` })}
          value={friendship}
          onValueChange={onFriendshipChange}
          options={friendships.map((value) => ({
            value,
            label: intl.formatMessage({ id: `teams.friendship.${value}` }),
          }))}
        />
      </div>
    </Sheet>
  )
}
