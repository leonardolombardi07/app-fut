import { type ComponentProps, type ReactNode } from 'react'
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
  /** In place of the choice of how the day plays, where there is one way only. */
  about?: ReactNode
  onGenerate: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'teams.generate' })}
      description={intl.formatMessage({ id: 'teams.generate.description' })}
      footer={
        <Button fullWidth data-testid="generate-submit" onClick={onGenerate}>
          <FormattedMessage id="teams.generate.submit" />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {about ?? <SetupChoices setups={setups} value={kind} onValueChange={onKindChange} />}
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold">
            <FormattedMessage id="teams.friendship" />
          </p>
          <Segmented
            label={intl.formatMessage({ id: 'teams.friendship' })}
            value={friendship}
            onValueChange={onFriendshipChange}
            options={friendships.map((value) => ({
              value,
              label: intl.formatMessage({ id: `teams.friendship.${value}` }),
            }))}
          />
          <p className="text-sm text-text-muted">
            <FormattedMessage id={`teams.friendship.${friendship}.hint`} />
          </p>
        </div>
      </div>
    </Sheet>
  )
}
