import { type Session } from '@repo/domain'
import { Check, Share2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { createInvite, useGroup, useInvites, useStanding, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { sessionWhen } from '../../../-shared/session-panel'

/**
 * Shares the pelada from every one of its areas. An organizer hands out the
 * day's invite (made on the first share), so whoever opens it can confirm;
 * anyone else passes on that invite when there is one, else the pelada's page.
 */
export function ShareSession({ session }: { session: Session }) {
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(session.groupId)
  const viewer = useViewer()
  const { can } = useStanding(session.groupId, viewer.playerId)
  const invites = useInvites(session.groupId)
  const [copied, setCopied] = useState(false)
  const invite = invites.find((row) => row.sessionId === session.id)
  const mints = can('session.manage') && session.status !== 'cancelled'

  async function share() {
    if (!group) return
    const when = sessionWhen(intl, format, session)
    const inviteId =
      invite?.id ??
      (mints
        ? await createInvite({ groupId: group.id, sessionId: session.id, requires: 'nothing' })
        : undefined)
    const url = absoluteUrl(inviteId === undefined ? `/app/pelada/${session.id}` : `/i/${inviteId}`)
    const outcome = await shareOrCopy({
      url,
      text: intl.formatMessage(
        { id: inviteId === undefined ? 'session.share.view' : 'session.share.message' },
        { group: group.name, when, url },
      ),
    })
    if (outcome === 'copied') {
      setCopied(true)
      window.setTimeout(() => {
        setCopied(false)
      }, 2500)
    }
  }

  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: 'session.share.label' })}
        data-testid="session-share"
        className="sm:size-9 [&>svg]:size-4.5"
        onClick={() => {
          void share()
        }}
      >
        {copied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
      </IconButton>
      <span role="status" className="sr-only">
        {copied ? <FormattedMessage id="common.copied" /> : null}
      </span>
    </>
  )
}
