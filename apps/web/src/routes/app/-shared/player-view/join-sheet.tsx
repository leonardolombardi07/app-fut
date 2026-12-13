import { displayName, type GroupId, type Player, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { coreSubject, mergePlayers, useJoinPreview, useMemberships, usePlayers } from '@/lib/data'
import { useFormat, type Format } from '@/lib/format'
import { PlayerAvatar } from '../player-avatar'

/*
 * Two records of the group that are one person (design note, 1.4): an
 * organizer picks the other, chooses which stays, reads both sides and the
 * sum, money included, and confirms in the footer. Never optimistic and never
 * undone; refused, with the day named, when both were there on one day.
 * Only unlinked Players: a linked one is joined by its person accepting
 * (owner's decision 5, 2026-12-12).
 */
export function JoinSheet({
  groupId,
  player,
  open,
  onOpenChange,
  onJoinedAway,
}: {
  groupId: GroupId
  player: Player
  open: boolean
  onOpenChange: (open: boolean) => void
  /** This profile went into the other: leave it. */
  onJoinedAway: () => void
}) {
  const intl = useIntl()
  const [other, setOther] = useState<PlayerId>()
  const [keepThis, setKeepThis] = useState(true)
  const [busy, setBusy] = useState(false)
  const keep = other === undefined ? undefined : keepThis ? player.id : other
  const merge = other === undefined ? undefined : keepThis ? other : player.id
  const preview = useJoinPreview(
    keep === undefined || merge === undefined ? undefined : { groupId, keep, merge },
    busy,
  )

  function close(next: boolean) {
    if (!next) {
      setOther(undefined)
      setKeepThis(true)
    }
    onOpenChange(next)
  }

  async function join(): Promise<void> {
    if (keep === undefined || merge === undefined) return
    setBusy(true)
    const joined = await mergePlayers({ groupId, keep, merge })
    setBusy(false)
    if (!joined) return
    close(false)
    if (merge === player.id) onJoinedAway()
  }

  const ready = preview !== undefined && preview.metOn === undefined
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={close}
      title={intl.formatMessage({ id: 'link.join.title' }, { name: displayName(player) })}
      description={intl.formatMessage({ id: 'link.join.description' })}
      testId="link-join"
      footer={
        other === undefined ? undefined : (
          <div className="flex flex-col gap-2">
            {ready ? (
              <>
                <p className="text-sm font-semibold" data-testid="link-join-question">
                  <FormattedMessage id="link.join.question" />
                </p>
                <Button
                  variant="danger"
                  fullWidth
                  pending={busy}
                  disabled={busy}
                  data-testid="link-join-confirm"
                  onClick={() => {
                    void join()
                  }}
                >
                  <FormattedMessage id="link.join.confirm" />
                </Button>
              </>
            ) : null}
            <Button
              variant="ghost"
              fullWidth
              disabled={busy}
              data-testid="link-join-back"
              onClick={() => {
                setOther(undefined)
                setKeepThis(true)
              }}
            >
              <FormattedMessage id="link.join.back" />
            </Button>
          </div>
        )
      }
    >
      <WhileOpen open={open}>
        {other === undefined ? (
          <Pick groupId={groupId} player={player} onPick={setOther} />
        ) : (
          <Compare
            groupId={groupId}
            player={player}
            otherId={other}
            keepThis={keepThis}
            onKeepThisChange={setKeepThis}
            preview={preview}
          />
        )}
      </WhileOpen>
    </Sheet>
  )
}

/** 0 when the name starts with what is typed: those come first. */
function startsWith(each: Player, typed: string): number {
  return displayName(each).toLocaleLowerCase('pt-BR').startsWith(typed) ? 0 : 1
}

/** The group's other unlinked Players, the names nearest the typed text first. */
function Pick({
  groupId,
  player,
  onPick,
}: {
  groupId: GroupId
  player: Player
  onPick: (id: PlayerId) => void
}) {
  const intl = useIntl()
  const [query, setQuery] = useState('')
  const memberships = useMemberships(groupId)
  const players = usePlayers([coreSubject(groupId)])
  const typed = query.trim().toLocaleLowerCase('pt-BR')
  const candidates = memberships
    .flatMap((membership) => {
      const each = players.get(membership.playerId)
      return each === undefined || each.id === player.id || each.personId !== undefined
        ? []
        : [each]
    })
    .filter((each) => typed === '' || displayName(each).toLocaleLowerCase('pt-BR').includes(typed))
    .sort((a, b) => {
      const first = startsWith(a, typed) - startsWith(b, typed)
      return first || displayName(a).localeCompare(displayName(b), 'pt-BR')
    })
  return (
    <div className="flex flex-col gap-3">
      <TextField
        type="search"
        label={intl.formatMessage({ id: 'link.join.search' })}
        placeholder={intl.formatMessage({ id: 'link.join.search.placeholder' })}
        value={query}
        autoComplete="off"
        enterKeyHint="search"
        data-testid="link-join-search"
        onChange={(event) => {
          setQuery(event.target.value)
        }}
      />
      {candidates.length === 0 ? (
        <p role="status" className="text-sm text-text-muted" data-testid="link-join-empty">
          <FormattedMessage id="link.join.empty" />
        </p>
      ) : (
        <ul className="flex flex-col" aria-label={intl.formatMessage({ id: 'link.join.results' })}>
          {candidates.map((each) => (
            <li key={each.id}>
              <button
                type="button"
                data-testid={`link-join-pick-${each.id}`}
                className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
                onClick={() => {
                  onPick(each.id)
                }}
              >
                <PlayerAvatar player={each} size="sm" zoomable={false} />
                <span className="min-w-0 flex-1 truncate font-semibold">{displayName(each)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function balanceText(format: Format, balance: number) {
  if (balance > 0) {
    return <FormattedMessage id="link.join.owes" values={{ amount: format.money(balance) }} />
  }
  if (balance < 0) {
    return <FormattedMessage id="link.join.credit" values={{ amount: format.money(-balance) }} />
  }
  return <FormattedMessage id="link.join.settled" />
}

/** Both sides and the sum: money read before an act that cannot be undone stays in sight. */
function Compare({
  player,
  otherId,
  keepThis,
  onKeepThisChange,
  preview,
  groupId,
}: {
  groupId: GroupId
  player: Player
  otherId: PlayerId
  keepThis: boolean
  onKeepThisChange: (keepThis: boolean) => void
  preview: ReturnType<typeof useJoinPreview>
}) {
  const intl = useIntl()
  const format = useFormat()
  const players = usePlayers([coreSubject(groupId)])
  const other = players.get(otherId)
  if (other === undefined) return null
  const sides = [player, other]
  const rows = sides.map((each) => preview?.players.find((row) => row.playerId === each.id))
  const balances = rows.map((row) => row?.balance)
  const showsMoney = balances.every((balance) => balance !== undefined)
  const days = rows.reduce((sum, row) => sum + (row?.days ?? 0), 0)
  const money = balances.reduce<number>((sum, balance) => sum + (balance ?? 0), 0)
  const kept = keepThis ? player : other
  return (
    <div className="flex flex-col gap-4">
      <Segmented<'this' | 'other'>
        label={intl.formatMessage({ id: 'link.join.keep' })}
        showLabel
        value={keepThis ? 'this' : 'other'}
        onValueChange={(value) => {
          onKeepThisChange(value === 'this')
        }}
        options={[
          { value: 'this', label: displayName(player) },
          { value: 'other', label: displayName(other) },
        ]}
      />
      {preview === undefined ? (
        <div className="h-40 animate-pulse rounded-xl bg-surface-muted" aria-hidden="true" />
      ) : (
        <table className="w-full table-fixed text-sm" data-testid="link-join-compare">
          <thead>
            <tr className="text-left">
              <th scope="col" className="w-1/4">
                <span className="sr-only">
                  <FormattedMessage id="link.join.keep" />
                </span>
              </th>
              {sides.map((each) => (
                <th key={each.id} scope="col" className="px-1 pb-2 align-bottom font-semibold">
                  <span className="flex min-w-0 flex-col items-start gap-1">
                    <PlayerAvatar player={each} size="sm" zoomable={false} />
                    <span className="w-full truncate">{displayName(each)}</span>
                  </span>
                </th>
              ))}
              <th scope="col" className="px-1 pb-2 align-bottom font-semibold">
                <FormattedMessage id="link.join.after" />
                <span className="block truncate font-normal text-text-muted">
                  {displayName(kept)}
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border border-t border-border">
            <tr>
              <th scope="row" className="py-2 text-left font-normal text-text-muted">
                <FormattedMessage id="link.join.days" />
              </th>
              {sides.map((each, index) => (
                <td key={each.id} className="px-1 py-2 tabular-nums">
                  {intl.formatNumber(rows[index]?.days ?? 0)}
                </td>
              ))}
              <td className="px-1 py-2 font-semibold tabular-nums">{intl.formatNumber(days)}</td>
            </tr>
            {showsMoney ? (
              <tr data-testid="link-join-balances">
                <th scope="row" className="py-2 text-left font-normal text-text-muted">
                  <FormattedMessage id="link.join.balance" />
                </th>
                {sides.map((each, index) => (
                  <td key={each.id} className="px-1 py-2">
                    {balanceText(format, rows[index]?.balance ?? 0)}
                  </td>
                ))}
                <td className="px-1 py-2 font-semibold">{balanceText(format, money)}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      )}
      {preview?.metOn === undefined ? null : (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-warning px-3 py-3"
          data-testid="link-join-met"
        >
          <p className="text-sm">
            <FormattedMessage id="link.join.met" />
          </p>
          {preview.metOn.kind === 'session' ? (
            <Link
              to="/app/pelada/$sessionId"
              params={{ sessionId: preview.metOn.sessionId }}
              className={buttonClass({ variant: 'secondary', size: 'sm' })}
              data-testid="link-join-met-open"
            >
              <FormattedMessage id="link.join.met.open" />
            </Link>
          ) : (
            <Link
              to="/app/campeonatos/$competitionId"
              params={{ competitionId: preview.metOn.competitionId }}
              className={buttonClass({ variant: 'secondary', size: 'sm' })}
              data-testid="link-join-met-open"
            >
              <FormattedMessage id="link.join.met.open" />
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
