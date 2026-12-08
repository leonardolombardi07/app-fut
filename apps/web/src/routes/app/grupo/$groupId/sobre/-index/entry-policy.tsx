import { type Group } from '@repo/domain'
import { setEntryPolicy } from '@/lib/data'
import { EntryPolicyFields, activeToggles } from '../../../-shared/entry-policy-fields'

/** How many of the switches are on: what the overview and the editor both count. */
export function entryRuleCount(group: Pick<Group, 'entryPolicy'>): number {
  return activeToggles(group.entryPolicy).size
}

/** The switches organizers turn the policy with. Live: each one is saved as it flips. */
export function EntryPolicyEditor({ group, editable }: { group: Group; editable: boolean }) {
  return (
    <EntryPolicyFields
      value={group.entryPolicy}
      disabled={!editable}
      onChange={(policy) => {
        void setEntryPolicy({ groupId: group.id, policy })
      }}
    />
  )
}
