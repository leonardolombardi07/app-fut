import { defaultRotationRules, type GroupId } from '@repo/domain'
import {
  addPlayer,
  createInvite,
  setEntryPolicy,
  setGroupIdentity,
  setGroupRotation,
  uploadGroupPicture,
} from '@/lib/data'
import { type GroupDraft, type PartId } from './draft'

/**
 * What `createGroup` does not take, sent once it has confirmed: the same
 * commands the group's Sobre sends, one after another in the steps' order, and only what differs
 * from what a new group gets. A failure is reported by the command itself and
 * does not stop the rest: the group exists, and what failed stays to be set in
 * its Sobre. Returns the parts that failed, in the steps' order.
 */
export async function sendExtras(groupId: GroupId, draft: GroupDraft): Promise<PartId[]> {
  const failed = new Set<PartId>()

  if (JSON.stringify(draft.rotation) !== JSON.stringify(defaultRotationRules)) {
    if (!(await setGroupRotation({ groupId, rotation: draft.rotation }))) failed.add('rodizio')
  }

  for (const organizer of draft.organizers) {
    const added = await addPlayer({
      groupId,
      person: {
        firstName: organizer.firstName,
        ...(organizer.lastName === undefined ? {} : { lastName: organizer.lastName }),
        role: 'admin',
      },
    })
    if (added === undefined) failed.add('organizadores')
  }

  /* A picture is one of the group's files, so it waits for the group. */
  const avatar =
    draft.picture === undefined ? undefined : await uploadGroupPicture(groupId, draft.picture.blob)
  if (draft.picture !== undefined && avatar === undefined) failed.add('visual')
  if (avatar !== undefined || draft.shortName !== undefined) {
    const applied = await setGroupIdentity({
      groupId,
      ...(avatar === undefined ? {} : { avatar }),
      ...(draft.shortName === undefined ? {} : { shortName: draft.shortName }),
    })
    if (!applied) failed.add('visual')
  }

  if (draft.entryPolicy.kind !== 'open') {
    if (!(await setEntryPolicy({ groupId, policy: draft.entryPolicy }))) failed.add('autorizacoes')
  }
  if (draft.invite !== undefined) {
    if ((await createInvite({ groupId, requires: draft.invite })) === undefined) {
      failed.add('autorizacoes')
    }
  }

  const order: readonly PartId[] = ['rodizio', 'organizadores', 'visual', 'autorizacoes']
  return order.filter((part) => failed.has(part))
}
