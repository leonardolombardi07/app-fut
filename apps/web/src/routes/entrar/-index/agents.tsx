import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import { dot, space } from '@/lib/punctuation'
import { listAgents, revokeAgent, type ConnectedAgent } from '../-shared/account-api'
import { Notice } from '../-shared/frame'

/** The scopes a person grants, counted on each row (a refresh token's is not one). */
const counted = new Set(['read', 'write', 'sensitive'])

/** The assistants this account connected (OAuth grants), each disconnected with a tap. */
export function Agents() {
  const intl = useIntl()
  const format = useFormat()
  const [agents, setAgents] = useState<ConnectedAgent[] | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<string | undefined>(undefined)

  async function load() {
    const answer = await listAgents()
    if (answer.ok) setAgents(answer.body.agents)
    else setFailed(true)
  }
  useEffect(() => {
    void load()
  }, [])

  async function revoke(id: string) {
    setBusy(id)
    const answer = await revokeAgent(id)
    setBusy(undefined)
    if (!answer.ok) {
      setFailed(true)
      return
    }
    await load()
  }

  const title = intl.formatMessage({ id: 'agents.list.title' })
  return (
    <section className="flex flex-col gap-3" data-testid="sign-in-agents">
      <div className="flex items-center gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'agents.list.help' })} />
      </div>
      {failed ? (
        <Notice tone="danger">
          <FormattedMessage id="signIn.failed" />
        </Notice>
      ) : null}
      {agents === undefined ? (
        <div className="h-16 animate-pulse rounded-xl bg-surface" aria-hidden />
      ) : agents.length === 0 ? (
        <p className="text-text-muted" data-testid="sign-in-agents-empty">
          <FormattedMessage id="agents.list.empty" />
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {agents.map((agent) => {
            const name =
              agent.name === '' ? intl.formatMessage({ id: 'agents.consent.unnamed' }) : agent.name
            const host = agent.verifiedHost ?? agent.returnHost
            const used = agent.lastTokenAt ?? agent.since
            return (
              <li
                key={agent.id}
                className="flex min-h-16 items-center justify-between gap-3 px-4 py-2"
                data-testid="sign-in-agent-row"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{name}</span>
                  {host === null ? null : (
                    <span className="truncate text-sm text-text-muted">{host}</span>
                  )}
                  <span className="text-sm text-text-muted">
                    <FormattedMessage
                      id="agents.list.scopes"
                      values={{ count: agent.scopes.filter((scope) => counted.has(scope)).length }}
                    />
                    {used === null ? null : (
                      <>
                        {dot}
                        <FormattedMessage
                          id={
                            agent.lastTokenAt === null
                              ? 'agents.list.since'
                              : 'agents.list.lastUsed'
                          }
                          values={{ date: format.date(used) }}
                        />
                      </>
                    )}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  pending={busy === agent.id}
                  data-testid="sign-in-agent-revoke"
                  onClick={() => {
                    void revoke(agent.id)
                  }}
                >
                  <FormattedMessage id="agents.list.revoke" />
                  <span className="sr-only">
                    {space}
                    {name}
                  </span>
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
