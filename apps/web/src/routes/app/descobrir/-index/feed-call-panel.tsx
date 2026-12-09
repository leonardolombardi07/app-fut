import { type DiscoverFeedItem, type OpenCallId } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { useCallCompetitions, useCallSessions, useDiscoverCall } from '@/lib/data'
import { SideView } from '../../-shared/side-view'
import { CallDetails } from './call-details'
import { callTitle } from './words'
import { callOfItem, labelsOfItem, type Viewer } from './world'

/**
 * The panel of a call the feed offers, opened by its address (`?ver=`): read
 * by id from the feed's own query, never from the list of every call, whose
 * rows name everyone who answered. Nothing when the feed does not offer it.
 */
export function FeedCallPanel({
  callId,
  viewer,
  now,
  onClose,
}: {
  callId: OpenCallId
  viewer: Viewer
  now: string
  onClose: () => void
}) {
  const item = useDiscoverCall(callId)
  return item === undefined ? null : (
    <Opened item={item} viewer={viewer} now={now} onClose={onClose} />
  )
}

function Opened({
  item,
  viewer,
  now,
  onClose,
}: {
  item: DiscoverFeedItem
  viewer: Viewer
  now: string
  onClose: () => void
}) {
  const intl = useIntl()
  const call = useMemo(() => callOfItem(item, viewer.playerId), [item, viewer.playerId])
  const calls = useMemo(() => [call], [call])
  /* What a card does not carry: the pelada's counts, the championship's teams and games. */
  const sessions = useCallSessions(calls)
  const competitions = useCallCompetitions(calls)
  const labels = labelsOfItem(item)
  if (labels === undefined) return null
  return (
    <SideView
      onClose={onClose}
      title={callTitle(intl, call, labels)}
      kicker={intl.formatMessage({ id: `discover.kind.${call.kind}` })}
      testId="discover-panel"
    >
      <CallDetails
        call={call}
        labels={labels}
        left={item.call.left}
        session={call.kind === 'session' ? sessions.get(call.sessionId) : undefined}
        competition={call.kind === 'session' ? undefined : competitions.get(call.id)}
        viewer={viewer}
        now={now}
        manage={false}
      />
    </SideView>
  )
}
