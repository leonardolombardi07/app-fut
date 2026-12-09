import { type MembershipId, type Player } from '@repo/domain'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { lazySheet } from '@/components/ui/sheet'

/*
 * "Adicionar organizador", always in sight under a group's organizers, in its
 * Sobre and while it is created: it makes a member one, or adds someone new
 * straight in as one. Each screen keeps its own list and says how it writes.
 */

/** A member who does not organize yet. */
export type OrganizerCandidate = { membershipId: MembershipId; player: Player; name: string }

/** Someone not in the group yet: a profile without an account, claimed through an invite. */
export type NewOrganizer = { firstName: string; lastName?: string }

const sheet = lazySheet(() =>
  import('./add-organizer-sheet').then((module) => module.AddOrganizerSheet),
)

export function AddOrganizer({
  candidates,
  onPromote,
  onAddNew,
  disabled = false,
}: {
  /** Absent while the group does not exist yet: nobody to promote. */
  candidates: readonly OrganizerCandidate[] | undefined
  /** Resolves once confirmed; `false` after the failure was reported. */
  onPromote: (membershipId: MembershipId) => Promise<boolean>
  onAddNew: (person: NewOrganizer) => Promise<boolean>
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        className="self-start"
        disabled={disabled}
        aria-haspopup="dialog"
        data-testid="organizer-add"
        {...sheet.intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Plus aria-hidden="true" className="size-4" />
        <FormattedMessage id="group.overview.organizers.add" />
      </Button>
      <sheet.Sheet
        open={open}
        onOpenChange={setOpen}
        candidates={candidates}
        onPromote={onPromote}
        onAddNew={onAddNew}
      />
    </>
  )
}
