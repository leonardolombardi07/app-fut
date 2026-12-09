import { PersonName, type MembershipId } from '@repo/domain'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { PlayerAvatar } from '../../-shared/player-avatar'
import { type NewOrganizer, type OrganizerCandidate } from './add-organizer'

/*
 * Loaded through `lazySheet` by `AddOrganizer`: never import it statically.
 * Either part closes the sheet once its write is confirmed.
 */

/** The name as typed: the first word is the first name, the rest the last. */
function personOf(typed: string): NewOrganizer | undefined {
  const [first, ...rest] = typed.trim().split(/\s+/u)
  const firstName = PersonName.safeParse(first)
  if (!firstName.success) return undefined
  if (rest.length === 0) return { firstName: firstName.data }
  const lastName = PersonName.safeParse(rest.join(' '))
  return lastName.success ? { firstName: firstName.data, lastName: lastName.data } : undefined
}

export function AddOrganizerSheet({
  open,
  onOpenChange,
  candidates,
  onPromote,
  onAddNew,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  candidates: readonly OrganizerCandidate[] | undefined
  onPromote: (membershipId: MembershipId) => Promise<boolean>
  onAddNew: (person: NewOrganizer) => Promise<boolean>
}) {
  const intl = useIntl()
  const formId = useId()
  const [typed, setTyped] = useState('')
  const [badName, setBadName] = useState(false)
  const [sending, setSending] = useState(false)

  function finish(write: Promise<boolean>): void {
    setSending(true)
    void write.then((applied) => {
      setSending(false)
      if (applied) onOpenChange(false)
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'group.overview.organizers.add' })}
      help={intl.formatMessage({ id: 'group.overview.organizers.add.help' })}
      testId="add-organizer-sheet"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          disabled={typed.trim() === ''}
          data-testid="add-organizer-new-submit"
        >
          <FormattedMessage id="group.overview.organizers.new.submit" />
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        {/* Absent while the group does not exist yet: it has no one to promote. */}
        {candidates === undefined ? null : (
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-text-muted">
              <FormattedMessage id="group.overview.organizers.members" />
            </h3>
            {candidates.length === 0 ? (
              <p className="text-sm text-text-muted" data-testid="add-organizer-no-members">
                <FormattedMessage id="group.overview.organizers.members.none" />
              </p>
            ) : (
              <Combobox<MembershipId>
                label={intl.formatMessage({ id: 'group.overview.organizers.pick' })}
                value={undefined}
                disabled={sending}
                options={candidates.map(({ membershipId, player, name }) => ({
                  value: membershipId,
                  label: name,
                  media: <PlayerAvatar player={player} size="sm" zoomable={false} />,
                }))}
                onValueChange={(membershipId) => {
                  finish(onPromote(membershipId))
                }}
                data-testid="add-organizer-member"
              />
            )}
          </section>
        )}
        <form
          noValidate
          id={formId}
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            /* Opened from inside another form, a submit bubbles up the React tree to it too. */
            event.stopPropagation()
            const person = personOf(typed)
            if (person === undefined) {
              setBadName(true)
              return
            }
            setBadName(false)
            finish(onAddNew(person))
          }}
        >
          <h3 className="text-sm font-semibold text-text-muted">
            <FormattedMessage id="group.overview.organizers.new" />
          </h3>
          <TextField
            label={intl.formatMessage({ id: 'group.overview.organizers.name' })}
            value={typed}
            maxLength={60}
            disabled={sending}
            data-testid="add-organizer-name"
            onChange={(event) => {
              setTyped(event.target.value)
            }}
            {...(badName
              ? { error: intl.formatMessage({ id: 'group.overview.organizers.name.error' }) }
              : {})}
          />
        </form>
      </div>
    </Sheet>
  )
}
