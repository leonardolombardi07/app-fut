import { GroupId, PersonId, subjectKey, type PlayerId, type SubjectKey } from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useParams } from '@tanstack/react-router'
import { useContext, useMemo, useSyncExternalStore } from 'react'
import { usePickedGroupId } from './current-group'
import { PageGroup, useAccount, type Viewer } from './persona'
import { prototypeEnabled } from './prototype'
import { signedIn } from './real-api'
import { subjectCollections } from './subjects/collections'
import { useSubjectsReady } from './subjects/ready'
import { onStore } from './subjects/store'

const none: readonly SubjectKey[] = []

/*
 * The account's own subject (`me`): who they are in each group comes from the
 * Players linked to their Person, which it holds. Waited for only where the
 * device may keep an account's rows: never on the server, nor where nobody is
 * signed in (a public page), where the viewer is the account's own id.
 */
function meOf(accountId: PlayerId): readonly SubjectKey[] {
  if (typeof document === 'undefined') return none
  return prototypeEnabled || signedIn() ? [subjectKey('me', accountId)] : none
}

/**
 * The subjects the viewer's own rows travel in, for reads of their own Players
 * and memberships: their `me`, or none where it is never waited for (`meOf`).
 */
export function useOwnSubjects(): readonly SubjectKey[] {
  const { accountId } = useAccount()
  return useMemo(() => meOf(accountId), [accountId])
}

function noCollection(): undefined {
  return undefined
}

function playersNow() {
  return subjectCollections().players
}

export function useViewer(): Viewer {
  const account = useAccount()
  const me = useMemo(() => meOf(account.accountId), [account.accountId])
  /* The shell waits here first, so no screen reads or writes before the account's Players are in. */
  useSubjectsReady(...me)
  /* The group of the page (in its address, or of the pelada or championship it opens), else the one picked. */
  const routeGroup = useParams({ strict: false, select: (params) => params.groupId })
  const pageGroup = useContext(PageGroup)
  const picked = usePickedGroupId()
  /* `null`: the page is of no group (an open championship), where they are their own account, as the server has it. */
  const groupId = routeGroup ?? (pageGroup === undefined ? picked : pageGroup)
  const personId = PersonId.parse(account.accountId)
  /* Made when the store opens: until then (a public page) no Player is linked. */
  const players = useSyncExternalStore(onStore, playersNow, noCollection)
  const { data: linked } = useLiveQuery((q) =>
    players === undefined
      ? undefined
      : q.from({ row: players }).where(({ row }) => eq(row.personId, personId)),
  )
  return useMemo(() => {
    const byGroup = new Map((linked ?? []).map((player) => [player.groupId, player.id]))
    function playerInGroup(id: string | undefined): PlayerId {
      return (id === undefined ? undefined : byGroup.get(GroupId.parse(id))) ?? account.accountId
    }
    return {
      persona: account.persona,
      accountId: account.accountId,
      playerId: playerInGroup(groupId ?? undefined),
      playerInGroup,
    }
  }, [account.persona, account.accountId, linked, groupId])
}
