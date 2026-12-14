import {
  ExpenseCategory,
  centavos,
  parseCentavos,
  resolveSplit,
  type AttachmentId,
  type CompetitionId,
  type PoolId,
  type ExpenseEntry,
  type GroupId,
  type LedgerAccess,
  type LedgerEntryId,
  type Party,
  type PlayerId,
  type SessionId,
  type SplitInput,
  type SplitMethod,
} from '@repo/domain'
import { useId, useMemo, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { RequiredMark, TextArea, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { coreSubject, recordExpense, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { cn } from '@/lib/cn'
import { AttachmentPicker } from './attachments'
import { categoryIcon, categoryLabel, moneyText } from './model'
import { PartyAvatar } from './party-avatar'
import { type NameOf } from './parties'

/** Amounts stay text while typed and become centavos only on reading. */
export type ExpenseDraft = {
  category: ExpenseCategory
  title: string
  amount: string
  date: string
  sessionId: SessionId | undefined
  competitionId: CompetitionId | undefined
  poolId: PoolId | undefined
  period: string | undefined
  paidBy: Party
  /** Who outside the group got it, as typed: blank is nobody named. */
  payee: string
  method: SplitMethod
  selected: readonly Party[]
  amounts: Readonly<Partial<Record<Party, string>>>
  units: Readonly<Partial<Record<Party, number>>>
  note: string
  attachments: readonly AttachmentId[]
}

export function draftOf(entry: ExpenseEntry): ExpenseDraft {
  return {
    category: entry.category,
    title: entry.title ?? '',
    amount: moneyText(entry.amount),
    date: entry.date,
    sessionId: entry.sessionId,
    competitionId: entry.competitionId,
    poolId: entry.poolId,
    period: entry.period,
    paidBy: entry.paidBy,
    payee: entry.payee ?? '',
    method: entry.method,
    selected: entry.shares.map((share) => share.party),
    amounts: Object.fromEntries(
      entry.shares.map((share) => [share.party, moneyText(share.amount)]),
    ),
    units: Object.fromEntries(entry.shares.map((share) => [share.party, share.units ?? 1])),
    note: entry.note ?? '',
    attachments: entry.attachments,
  }
}

export type SessionChoice = { id: SessionId; label: string; present: readonly PlayerId[] }

export type CompetitionChoice = { id: CompetitionId; label: string }

/** A rateio: only its members share what is spent in it. */
export type PoolChoice = { id: PoolId; label: string; members: readonly PlayerId[] }

function splitOf(draft: ExpenseDraft): SplitInput | undefined {
  if (draft.selected.length === 0) return undefined
  switch (draft.method) {
    case 'equal':
      return { method: 'equal', among: [...draft.selected] }
    case 'amounts':
      return {
        method: 'amounts',
        shares: draft.selected.map((party) => ({
          party,
          amount: parseCentavos(draft.amounts[party] ?? '') ?? centavos(0),
        })),
      }
    case 'units':
      return {
        method: 'units',
        shares: draft.selected.map((party) => ({ party, units: draft.units[party] ?? 1 })),
      }
  }
}

const shareInput =
  'min-h-11 w-24 rounded-xl border border-border bg-surface px-3 text-right text-base text-text aria-invalid:border-danger'

/** How many earlier names are offered at once: the most used, then the latest. */
const payeesShown = 4

/**
 * Who outside the group got the money: free text, with the names earlier
 * expenses were paid to one tap away, narrowed as one types.
 */
function PayeeField({
  value,
  payees,
  onChange,
}: {
  value: string
  payees: readonly string[]
  onChange: (payee: string) => void
}) {
  const intl = useIntl()
  const typed = value.trim().toLocaleLowerCase('pt-BR')
  const offered = payees
    .filter((name) => {
      const known = name.toLocaleLowerCase('pt-BR')
      return known !== typed && known.includes(typed)
    })
    .slice(0, payeesShown)
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <TextField
        label={intl.formatMessage({ id: 'ledger.expense.payee' })}
        help={intl.formatMessage({ id: 'ledger.expense.payee.help' })}
        placeholder={intl.formatMessage({ id: 'ledger.expense.payee.placeholder' })}
        value={value}
        maxLength={80}
        autoComplete="off"
        onChange={(event) => {
          onChange(event.target.value)
        }}
        data-testid="expense-payee"
      />
      {offered.length === 0 ? null : (
        <div
          className="scroll-strip flex gap-2 overflow-x-auto sm:flex-wrap"
          role="group"
          aria-label={intl.formatMessage({ id: 'ledger.expense.payee.earlier' })}
        >
          {offered.map((name) => (
            <Chip
              key={name}
              active={false}
              className="shrink-0"
              onClick={() => {
                onChange(name)
              }}
              data-testid="expense-payee-suggestion"
            >
              {name}
            </Chip>
          ))}
        </div>
      )}
    </div>
  )
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function ExpenseSheet(props: ComponentProps<typeof ExpenseSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <ExpenseSheetContent {...props} />
    </WhileOpen>
  )
}

/** The split is previewed with the same function the server resolves it with. */
function ExpenseSheetContent({
  open,
  onClose,
  groupId,
  initial,
  replacesId,
  candidates,
  monthly,
  sessions,
  competitions,
  pools,
  payees,
  access,
  viewer,
  nameOf,
}: {
  open: boolean
  onClose: () => void
  groupId: GroupId
  initial: ExpenseDraft
  /** Set when editing: the version this one replaces. */
  replacesId: LedgerEntryId | undefined
  /** Who can pay or share, besides the pot: the group, in a stable order. */
  candidates: readonly PlayerId[]
  monthly: readonly PlayerId[]
  sessions: readonly SessionChoice[]
  competitions: readonly CompetitionChoice[]
  pools: readonly PoolChoice[]
  /** Names earlier expenses were paid to outside the group, most used first (`payeesOf`). */
  payees: readonly string[]
  access: LedgerAccess
  viewer: PlayerId
  nameOf: NameOf
}) {
  const intl = useIntl()
  const players = usePlayers([coreSubject(groupId)])
  const formId = useId()
  const format = useFormat()
  const [draft, setDraft] = useState(initial)
  const [showErrors, setShowErrors] = useState(false)
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)

  /* The pot pays and shares only by an organizer's hand: it is the group's money. */
  const parties: readonly Party[] = useMemo(() => {
    const pool = pools.find((each) => each.id === draft.poolId)
    const session = sessions.find((each) => each.id === draft.sessionId)
    const people = pool
      ? [...pool.members]
      : [...new Set([...candidates, ...(session?.present ?? [])])]
    return access.manage ? ['pot', ...people] : people
  }, [access.manage, candidates, sessions, pools, draft.sessionId, draft.poolId])

  const amount = parseCentavos(draft.amount)
  const split = splitOf(draft)
  const resolved =
    amount !== undefined && amount > 0 && split ? resolveSplit(amount, split) : undefined
  const preview = new Map(
    resolved && 'shares' in resolved
      ? resolved.shares.map((share) => [share.party, share.amount])
      : [],
  )
  const assigned =
    draft.method === 'amounts'
      ? draft.selected.reduce(
          (sum, party) => sum + (parseCentavos(draft.amounts[party] ?? '') ?? 0),
          0,
        )
      : 0
  const session = sessions.find((each) => each.id === draft.sessionId)

  const amountError = amount === undefined || amount <= 0
  const splitError: 'nobody' | 'mismatch' | undefined =
    draft.selected.length === 0
      ? 'nobody'
      : resolved && 'problem' in resolved
        ? 'mismatch'
        : undefined

  function update(patch: Partial<ExpenseDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }

  /** Keep the parties in the list's order, so leftover centavos always go to the same people. */
  function select(next: Iterable<Party>) {
    const wanted = new Set(next)
    update({ selected: parties.filter((party) => wanted.has(party)) })
  }

  function close() {
    setDraft(initial)
    setShowErrors(false)
    onClose()
  }

  const categories = ExpenseCategory.options

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={(next) => {
        if (!next) close()
      }}
      size="wide"
      title={intl.formatMessage({
        id: replacesId === undefined ? 'ledger.expense.title.new' : 'ledger.expense.title.edit',
      })}
      {...(access.manage
        ? {}
        : { description: intl.formatMessage({ id: 'ledger.expense.memberHint' }) })}
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          disabled={uploading}
          data-testid="expense-submit"
        >
          <FormattedMessage id="ledger.expense.submit" />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-8"
        data-testid="expense-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (amountError || splitError !== undefined || !split) {
            setShowErrors(true)
            return
          }
          setSending(true)
          void recordExpense({
            groupId,
            title: draft.title,
            category: draft.category,
            amount,
            paidBy: draft.paidBy,
            payee: draft.payee,
            date: draft.date,
            split,
            ...(draft.sessionId === undefined ? {} : { sessionId: draft.sessionId }),
            ...(draft.competitionId === undefined ? {} : { competitionId: draft.competitionId }),
            ...(draft.poolId === undefined ? {} : { poolId: draft.poolId }),
            ...(draft.period === undefined ? {} : { period: draft.period }),
            ...(replacesId === undefined ? {} : { replacesId }),
            note: draft.note,
            attachments: draft.attachments,
          }).then((applied) => {
            setSending(false)
            if (applied) close()
          })
        }}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold">
              <FormattedMessage id="ledger.expense.category" />
              <RequiredMark />
            </legend>
            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
              {categories.map((category) => {
                const Icon = categoryIcon[category]
                return (
                  <Chip
                    key={category}
                    className="w-full px-2 sm:w-auto sm:px-4"
                    active={draft.category === category}
                    data-testid={`expense-category-${category}`}
                    onClick={() => {
                      update({ category })
                    }}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    <FormattedMessage id={categoryLabel[category]} />
                  </Chip>
                )
              })}
            </div>
          </fieldset>
          <TextField
            label={intl.formatMessage({ id: 'ledger.expense.name' })}
            placeholder={intl.formatMessage({ id: categoryLabel[draft.category] })}
            value={draft.title}
            maxLength={80}
            onChange={(event) => {
              update({ title: event.target.value })
            }}
            data-testid="expense-title"
          />
          {/* A phone's native date box does not fit beside the amount: they pair up once there is room. */}
          <div className="@container">
            <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
              <TextField
                label={intl.formatMessage({ id: 'ledger.expense.amount' })}
                required
                inputMode="decimal"
                value={draft.amount}
                onChange={(event) => {
                  update({ amount: event.target.value })
                }}
                data-testid="expense-amount"
                {...(showErrors && amountError
                  ? { error: intl.formatMessage({ id: 'ledger.expense.error.amount' }) }
                  : {})}
              />
              <TextField
                label={intl.formatMessage({ id: 'ledger.expense.date' })}
                type="date"
                value={draft.date}
                required
                onChange={(event) => {
                  if (event.target.value !== '') update({ date: event.target.value })
                }}
                data-testid="expense-date"
              />
            </div>
          </div>
          {sessions.length + competitions.length + pools.length === 0 ? null : (
            <Combobox
              label={intl.formatMessage({ id: 'ledger.expense.context' })}
              value={
                draft.sessionId !== undefined
                  ? `s:${draft.sessionId}`
                  : draft.competitionId !== undefined
                    ? `c:${draft.competitionId}`
                    : draft.poolId !== undefined
                      ? `p:${draft.poolId}`
                      : ''
              }
              options={[
                { value: '', label: intl.formatMessage({ id: 'ledger.expense.context.none' }) },
                ...sessions.map((each) => ({
                  value: `s:${each.id}`,
                  label: each.label,
                  group: intl.formatMessage({ id: 'ledger.filter.sessions' }),
                })),
                ...pools.map((each) => ({
                  value: `p:${each.id}`,
                  label: each.label,
                  group: intl.formatMessage({ id: 'ledger.pools' }),
                })),
                ...competitions.map((each) => ({
                  value: `c:${each.id}`,
                  label: each.label,
                  group: intl.formatMessage({ id: 'ledger.filter.competitions' }),
                })),
              ]}
              onValueChange={(value) => {
                const pool = pools.find((each) => `p:${each.id}` === value)
                update({
                  sessionId: sessions.find((each) => `s:${each.id}` === value)?.id,
                  competitionId: competitions.find((each) => `c:${each.id}` === value)?.id,
                  poolId: pool?.id,
                  ...(pool === undefined ? {} : { selected: pool.members }),
                })
              }}
              data-testid="expense-context"
            />
          )}
          <Combobox
            label={intl.formatMessage({ id: 'ledger.expense.paidBy' })}
            required
            value={draft.paidBy}
            disabled={!access.manage}
            options={(access.manage ? parties : [viewer]).map((party) => ({
              value: party,
              label: nameOf(party),
              media: <PartyAvatar party={party} players={players} />,
            }))}
            onValueChange={(paidBy) => {
              update({ paidBy })
            }}
            data-testid="expense-paid-by"
          />
          <PayeeField
            value={draft.payee}
            payees={payees}
            onChange={(payee) => {
              update({ payee })
            }}
          />
          <TextArea
            label={intl.formatMessage({ id: 'ledger.expense.note' })}
            placeholder={intl.formatMessage({ id: 'ledger.expense.notePlaceholder' })}
            value={draft.note}
            maxLength={500}
            className="min-h-20"
            onChange={(event) => {
              update({ note: event.target.value })
            }}
          />
          <AttachmentPicker
            groupId={groupId}
            value={draft.attachments}
            onChange={(attachments) => {
              update({ attachments })
            }}
            onBusyChange={setUploading}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold">
              <FormattedMessage id="ledger.expense.splitAmong" />
              <RequiredMark />
            </legend>
            <div className="scroll-strip flex gap-2 overflow-x-auto sm:flex-wrap">
              {access.manage ? (
                <Chip
                  active={draft.selected.length === 1 && draft.selected[0] === 'pot'}
                  onClick={() => {
                    select(['pot'])
                  }}
                  data-testid="split-pick-pot"
                >
                  <FormattedMessage id="ledger.expense.pick.pot" />
                </Chip>
              ) : null}
              {session ? (
                <Chip
                  active={false}
                  onClick={() => {
                    select(session.present)
                  }}
                  data-testid="split-pick-present"
                >
                  <FormattedMessage id="ledger.expense.pick.present" />
                </Chip>
              ) : null}
              {monthly.length === 0 ? null : (
                <Chip
                  active={false}
                  onClick={() => {
                    select(monthly)
                  }}
                  data-testid="split-pick-monthly"
                >
                  <FormattedMessage id="ledger.expense.pick.monthly" />
                </Chip>
              )}
              <Chip
                active={false}
                onClick={() => {
                  select(candidates)
                }}
              >
                <FormattedMessage id="ledger.expense.pick.everyone" />
              </Chip>
              <Chip
                active={false}
                onClick={() => {
                  select([])
                }}
              >
                <FormattedMessage id="ledger.expense.pick.clear" />
              </Chip>
            </div>
          </fieldset>
          <Segmented
            label={intl.formatMessage({ id: 'ledger.expense.method' })}
            showLabel
            required
            value={draft.method}
            onValueChange={(method) => {
              update({ method })
            }}
            options={[
              { value: 'equal', label: intl.formatMessage({ id: 'ledger.expense.method.equal' }) },
              {
                value: 'amounts',
                label: intl.formatMessage({ id: 'ledger.expense.method.amounts' }),
              },
              { value: 'units', label: intl.formatMessage({ id: 'ledger.expense.method.units' }) },
            ]}
          />
          <p role="status" className="min-h-6 text-sm font-semibold" data-testid="split-status">
            {draft.method === 'amounts' && amount !== undefined && assigned !== amount ? (
              <span className="text-danger">
                <FormattedMessage
                  id={assigned < amount ? 'ledger.expense.left' : 'ledger.expense.over'}
                  values={{ amount: format.money(Math.abs(amount - assigned)) }}
                />
              </span>
            ) : draft.method === 'equal' && preview.size > 0 ? (
              <FormattedMessage
                id="ledger.expense.each"
                values={{ amount: format.money(Math.max(...preview.values())) }}
              />
            ) : null}
          </p>
          <ul
            /* A list of its own only beside the form: on a phone the sheet scrolls, never a box inside it. */
            className="divide-y divide-border rounded-2xl border border-border px-3 md:max-h-96 md:overflow-y-auto"
            aria-label={intl.formatMessage({ id: 'ledger.expense.splitAmong' })}
            data-testid="split-list"
          >
            {parties.map((party) => {
              const included = draft.selected.includes(party)
              const name = nameOf(party)
              const share = preview.get(party)
              return (
                <li key={party} className="flex min-h-12 items-center gap-3 py-1">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-action"
                      checked={included}
                      onChange={() => {
                        select(
                          included
                            ? draft.selected.filter((each) => each !== party)
                            : [...draft.selected, party],
                        )
                      }}
                      data-testid={`split-include-${party}`}
                    />
                    <span className={cn('truncate', party === 'pot' && 'font-semibold')}>
                      {name}
                    </span>
                  </label>
                  {included && draft.method === 'amounts' ? (
                    <input
                      className={shareInput}
                      inputMode="decimal"
                      aria-label={intl.formatMessage({ id: 'ledger.expense.shareOf' }, { name })}
                      value={draft.amounts[party] ?? ''}
                      onChange={(event) => {
                        update({ amounts: { ...draft.amounts, [party]: event.target.value } })
                      }}
                      data-testid={`split-amount-${party}`}
                    />
                  ) : null}
                  {included && draft.method === 'units' ? (
                    <input
                      className={shareInput}
                      type="number"
                      min={1}
                      max={100}
                      inputMode="numeric"
                      aria-label={intl.formatMessage({ id: 'ledger.expense.unitsOf' }, { name })}
                      value={draft.units[party] ?? 1}
                      onChange={(event) => {
                        const units = Math.min(
                          100,
                          Math.max(1, Math.round(Number(event.target.value) || 1)),
                        )
                        update({ units: { ...draft.units, [party]: units } })
                      }}
                      data-testid={`split-units-${party}`}
                    />
                  ) : null}
                  {included && draft.method !== 'amounts' && share !== undefined ? (
                    <span className="w-24 text-right tabular-nums text-text-muted">
                      {format.money(share)}
                    </span>
                  ) : null}
                </li>
              )
            })}
          </ul>
          {draft.selected.includes('pot') ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="ledger.expense.potShare" />
            </p>
          ) : null}
          {showErrors && splitError !== undefined ? (
            <p role="alert" className="text-sm text-danger">
              <FormattedMessage
                id={
                  splitError === 'nobody'
                    ? 'ledger.expense.error.nobody'
                    : 'ledger.expense.error.mismatch'
                }
              />
            </p>
          ) : null}
        </div>
      </form>
    </Sheet>
  )
}
