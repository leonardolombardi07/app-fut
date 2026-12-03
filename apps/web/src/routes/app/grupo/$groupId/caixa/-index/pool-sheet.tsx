import { type GroupId, type Pool, type PlayerId, type PoolId } from '@repo/domain'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { FieldHelp, RequiredMark, TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { createPool, editPool } from '@/lib/data'
import { type NameOf } from '../../../../-shared/ledger/parties'

/**
 * Create a rateio or change it: its name and who takes part. Whoever is in a
 * rateio is who its expenses can be split among.
 */
export function PoolSheet({
  pool,
  groupId,
  people,
  viewer,
  nameOf,
  onClose,
  onCreated,
}: {
  /** Absent: a new rateio. */
  pool: Pool | undefined
  groupId: GroupId
  people: readonly PlayerId[]
  viewer: PlayerId
  nameOf: NameOf
  onClose: () => void
  onCreated: (id: PoolId) => void
}) {
  const intl = useIntl()
  const formId = useId()
  const [name, setName] = useState(pool?.name ?? '')
  /* A new rateio starts with whoever makes it. */
  const [members, setMembers] = useState<readonly PlayerId[]>(pool?.members ?? [viewer])
  const [showErrors, setShowErrors] = useState(false)
  const [sending, setSending] = useState(false)
  const nameError = name.trim() === ''
  const membersError = members.length === 0

  function toggle(id: PlayerId) {
    setMembers((current) =>
      current.includes(id) ? current.filter((each) => each !== id) : [...current, id],
    )
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: pool ? 'ledger.pool.edit' : 'ledger.pool.new' })}
      footer={
        <Button type="submit" form={formId} fullWidth pending={sending} data-testid="pool-submit">
          <FormattedMessage id={pool ? 'ledger.pool.submit.edit' : 'ledger.pool.submit.new'} />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4 pb-6"
        data-testid="pool-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (nameError || membersError) {
            setShowErrors(true)
            return
          }
          /* In the list's order, so the same people always split the same way. */
          const ordered = people.filter((id) => members.includes(id))
          setSending(true)
          if (pool) {
            void editPool({ poolId: pool.id, name, members: ordered }).then((applied) => {
              setSending(false)
              if (applied) onClose()
            })
          } else {
            void createPool({ groupId, name, members: ordered }).then((id) => {
              setSending(false)
              if (id !== undefined) onCreated(id)
            })
          }
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'ledger.pool.name' })}
          required
          placeholder={intl.formatMessage({ id: 'ledger.pool.namePlaceholder' })}
          value={name}
          maxLength={60}
          onChange={(event) => {
            setName(event.target.value)
          }}
          data-testid="pool-name"
          {...(showErrors && nameError
            ? { error: intl.formatMessage({ id: 'ledger.pool.error.name' }) }
            : {})}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 flex items-center gap-1 text-sm font-semibold">
            <FormattedMessage id="ledger.pool.members" />
            <RequiredMark />
            <span className="ml-1 font-normal text-text-muted">
              <FormattedMessage id="ledger.pool.membersCount" values={{ count: members.length }} />
            </span>
            {/* Inside the legend: a fieldset's legend must be its first child. */}
            <FieldHelp
              label={intl.formatMessage({ id: 'ledger.pool.members' })}
              help={intl.formatMessage({ id: 'ledger.pool.membersHint' })}
            />
          </legend>
          <div className="flex flex-wrap gap-2">
            <Chip
              active={false}
              onClick={() => {
                setMembers(people)
              }}
            >
              <FormattedMessage id="ledger.pool.everyone" />
            </Chip>
            <Chip
              active={false}
              onClick={() => {
                setMembers([])
              }}
            >
              <FormattedMessage id="ledger.pool.clear" />
            </Chip>
          </div>
          <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-2xl border border-border px-3">
            {people.map((id) => (
              <li key={id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-action"
                    checked={members.includes(id)}
                    onChange={() => {
                      toggle(id)
                    }}
                    data-testid={`pool-member-${id}`}
                  />
                  <span className="truncate">{nameOf(id)}</span>
                </label>
              </li>
            ))}
          </ul>
          {showErrors && membersError ? (
            <p role="alert" className="text-sm text-danger">
              <FormattedMessage id="ledger.pool.error.members" />
            </p>
          ) : null}
        </fieldset>
      </form>
    </Sheet>
  )
}
