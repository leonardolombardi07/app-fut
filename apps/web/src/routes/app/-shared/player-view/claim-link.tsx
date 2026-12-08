import { requestIdHeader, type Player } from '@repo/domain'
import { Check, Link2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { showFailure } from '@/lib/data/toast-store'

/*
 * For an organizer looking at someone they added who has no account yet: a
 * link that makes whoever opens it, signed in, that person (`account.ts` on
 * the server). Real API only; the prototype has no accounts. The server
 * checks everything again: the organizer, the group, that nobody has the
 * profile, that it is not a minor's.
 */

type State = { kind: 'idle' | 'busy' | 'copied' } | { kind: 'shown'; url: string }

export function ClaimLink({ player }: { player: Player }) {
  const intl = useIntl()
  const [state, setState] = useState<State>({ kind: 'idle' })

  async function make() {
    setState({ kind: 'busy' })
    const requestId = crypto.randomUUID()
    let path: string | undefined
    try {
      const response = await fetch('/api/account/claim-links', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', [requestIdHeader]: requestId },
        body: JSON.stringify({ playerId: player.id }),
      })
      const body: unknown = response.ok ? await response.json() : undefined
      if (typeof body === 'object' && body !== null && 'path' in body) {
        path = typeof body.path === 'string' ? body.path : undefined
      }
    } catch {
      path = undefined
    }
    if (path === undefined) {
      setState({ kind: 'idle' })
      showFailure('unknown', requestId.slice(0, 8))
      return
    }
    const url = `${window.location.origin}${path}`
    try {
      await navigator.clipboard.writeText(url)
      setState({ kind: 'copied' })
    } catch {
      /* No clipboard after a wait (iOS): the link is shown, to copy by hand. */
      setState({ kind: 'shown', url })
    }
  }

  const label = intl.formatMessage({ id: 'signIn.claimLink.action' })
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1" data-testid="claim-link">
      <Button
        variant="secondary"
        pending={state.kind === 'busy'}
        data-testid="claim-link-make"
        onClick={() => {
          void make()
        }}
      >
        {state.kind === 'copied' ? (
          <Check aria-hidden className="size-4" />
        ) : (
          <Link2 aria-hidden className="size-4" />
        )}
        <FormattedMessage
          id={
            state.kind === 'copied'
              ? 'signIn.claimLink.copied'
              : state.kind === 'busy'
                ? 'signIn.claimLink.busy'
                : 'signIn.claimLink.action'
          }
        />
      </Button>
      <FieldHelp label={label} help={intl.formatMessage({ id: 'signIn.claimLink.help' })} />
      {state.kind === 'shown' ? (
        <input
          readOnly
          aria-label={label}
          value={state.url}
          className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm"
          data-testid="claim-link-url"
          onFocus={(event) => {
            event.currentTarget.select()
          }}
        />
      ) : null}
    </div>
  )
}
