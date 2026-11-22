import { type GroupId, type PlayerId } from '@repo/domain'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { setCurrentGroup, useGroups, useMembershipsOf } from '@/lib/data'
import { cn } from '@/lib/cn'

/** Lets someone who is in several groups pick which one the app shows. Hidden with one group. */
export function GroupSwitcher({ viewerId, currentId }: { viewerId: PlayerId; currentId: GroupId }) {
  const intl = useIntl()
  const memberships = useMembershipsOf(viewerId)
  const groups = useGroups()
  const [open, setOpen] = useState(false)

  const mine = memberships.flatMap((membership) => {
    const group = groups.find((row) => row.id === membership.groupId)
    return group ? [{ group, role: membership.role }] : []
  })
  if (mine.length < 2) return null

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        data-testid="group-switch"
        onClick={() => {
          setOpen(true)
        }}
      >
        <FormattedMessage id="groups.switch" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={intl.formatMessage({ id: 'groups.title' })}>
        <ul className="flex flex-col gap-2">
          {mine.map(({ group, role }) => {
            const current = group.id === currentId
            return (
              <li key={group.id}>
                <button
                  type="button"
                  aria-pressed={current}
                  data-testid={`group-${group.id}`}
                  onClick={() => {
                    setCurrentGroup(group.id)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 text-left',
                    current ? 'border-text' : 'border-border',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{group.name}</span>
                    <span className="block text-sm text-text-muted">
                      <FormattedMessage id={`member.role.${role}`} />
                    </span>
                  </span>
                  {current ? <Check aria-hidden="true" className="size-5 shrink-0" /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      </Sheet>
    </>
  )
}
