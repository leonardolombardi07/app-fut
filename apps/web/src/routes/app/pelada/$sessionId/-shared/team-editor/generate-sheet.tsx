import { type TeamSetup } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { SetupChoices } from './setup-choices'
import { friendships, type Friendship } from './suggest-teams'

/** Auto-balance, as a starting point: how the day plays and what friendship is worth. */
export function GenerateSheet({
  open,
  onOpenChange,
  setups,
  kind,
  onKindChange,
  friendship,
  onFriendshipChange,
  onGenerate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  setups: readonly TeamSetup[]
  kind: TeamSetup['kind']
  onKindChange: (kind: TeamSetup['kind']) => void
  friendship: Friendship
  onFriendshipChange: (friendship: Friendship) => void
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
        <SetupChoices setups={setups} value={kind} onValueChange={onKindChange} />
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
