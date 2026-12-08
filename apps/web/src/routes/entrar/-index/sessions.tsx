import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { endSessions, listSessions, type DeviceSession } from '../-shared/account-api'
import { Notice } from '../-shared/frame'

/** The devices this account is signed in on, each one ended with a tap. */
export function Sessions() {
  const intl = useIntl()
  const format = useFormat()
  const [sessions, setSessions] = useState<DeviceSession[] | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<string | undefined>(undefined)

  async function load() {
    const answer = await listSessions()
    if (answer.ok) setSessions(answer.body.sessions)
    else setFailed(true)
  }
  useEffect(() => {
    void load()
  }, [])

  async function end(id: string) {
    setBusy(id)
    const answer = await endSessions(id)
    setBusy(undefined)
    if (!answer.ok) {
      setFailed(true)
      return
    }
    await load()
  }

  function deviceOf(session: DeviceSession): string {
    if (session.browser === null || session.system === null) {
      return (
        session.browser ?? session.system ?? intl.formatMessage({ id: 'signIn.sessions.unknown' })
      )
    }
    return intl.formatMessage(
      { id: 'signIn.sessions.device' },
      { browser: session.browser, system: session.system },
    )
  }

  const title = intl.formatMessage({ id: 'signIn.sessions.title' })
  const others = sessions?.filter((session) => !session.current).length ?? 0
  return (
    <section className="flex flex-col gap-3" data-testid="sign-in-sessions">
      <div className="flex items-center gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'signIn.sessions.help' })} />
      </div>
      {failed ? (
        <Notice tone="danger">
          <FormattedMessage id="signIn.failed" />
        </Notice>
      ) : null}
      {sessions === undefined ? (
        <div className="h-24 animate-pulse rounded-xl bg-surface" aria-hidden />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {sessions.map((session) => {
            const device = deviceOf(session)
            return (
              <li
                key={session.id}
                className="flex min-h-16 items-center justify-between gap-3 px-4 py-2"
                data-testid="sign-in-session-row"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{device}</span>
                  <span className="text-sm text-text-muted">
                    {session.current ? (
                      <FormattedMessage id="signIn.sessions.current" />
                    ) : (
                      <FormattedMessage
                        id="signIn.sessions.since"
                        values={{ date: format.date(session.startedAt) }}
                      />
                    )}
                  </span>
                </div>
                {session.current ? null : (
                  <Button
                    variant="secondary"
                    pending={busy === session.id}
                    data-testid="sign-in-session-end"
                    onClick={() => {
                      void end(session.id)
                    }}
                  >
                    <FormattedMessage id="signIn.sessions.end" />
                    <span className="sr-only">
                      {space}
                      {intl.formatMessage({ id: 'signIn.sessions.endLabel' }, { device })}
                    </span>
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {others > 1 ? (
        <Button
          variant="ghost"
          pending={busy === 'others'}
          data-testid="sign-in-sessions-end-others"
          onClick={() => {
            void end('others')
          }}
        >
          <FormattedMessage id="signIn.sessions.endOthers" />
        </Button>
      ) : null}
    </section>
  )
}
