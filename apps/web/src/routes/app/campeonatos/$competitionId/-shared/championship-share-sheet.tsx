import { type Competition } from '@repo/domain'
import { useIntl } from 'react-intl'
import { absoluteUrl } from '@/lib/share'
import { plain } from '../../../-shared/share/send'
import { ShareSheet } from '../../../-shared/share/share-sheet'

/** The public page's link, the one a championship sends: anyone can open it. */
export function ChampionshipShareSheet({
  open,
  onOpenChange,
  competition,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  competition: Competition
}) {
  const intl = useIntl()
  return (
    <ShareSheet<never>
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'championship.share' })}
      kicker={competition.name}
      text={(_chosen, url) =>
        intl.formatMessage(
          { id: 'championship.share.message' },
          { name: plain(competition.name), url },
        )
      }
      url={absoluteUrl(`/c/${competition.slug ?? competition.id}`)}
      testId="championship-share-sheet"
    />
  )
}
