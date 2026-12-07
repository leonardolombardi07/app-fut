import { PersonName } from '@repo/domain'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState, type SubmitEvent } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { prototypeEnabled } from '@/lib/data/prototype'
import { pageHead } from '@/lib/head'
import { accountState, createProfile, goTo } from './-shared/account-api'
import { Frame, Notice } from './-shared/frame'

/*
 * An account with no player yet says its name and gets a player of its own.
 * Someone an organizer already added should not: the page says how to claim
 * that profile instead (a link from the organizer), since merging two
 * players is not built.
 */
export const Route = createFileRoute('/entrar/perfil')({
  beforeLoad: () => {
    if (prototypeEnabled) throw redirect({ to: '/app' })
  },
  head: () => pageHead({ title: 'meta.signIn.profile.title', hidden: true }),
  ssr: false,
  component: Profile,
})

function Profile() {
  const intl = useIntl()
  const [ready, setReady] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [problem, setProblem] = useState<'invalid' | 'failed' | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void accountState().then((answer) => {
      if (!answer.ok || answer.body.account === null) {
        goTo('/entrar')
        return
      }
      if (answer.body.account.playerId !== null) {
        goTo('/app')
        return
      }
      /* What the provider called them, offered back to them alone. */
      const [given = '', ...rest] = answer.body.account.name.trim().split(/\s+/)
      setFirstName(given.slice(0, 40))
      setLastName(rest.join(' ').slice(0, 40))
      setReady(true)
    })
  }, [])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const first = PersonName.safeParse(firstName)
    const last = lastName.trim() === '' ? undefined : PersonName.safeParse(lastName)
    if (!first.success || (last !== undefined && !last.success)) {
      setProblem('invalid')
      return
    }
    setBusy(true)
    setProblem(undefined)
    const answer = await createProfile({
      firstName: first.data,
      ...(last?.success === true ? { lastName: last.data } : {}),
    })
    if (answer.ok) {
      goTo(answer.body.next)
      return
    }
    setBusy(false)
    if (answer.code === 'hasPlayer') goTo('/app')
    else setProblem(answer.status === 400 ? 'invalid' : 'failed')
  }

  return (
    <Frame title={<FormattedMessage id="signIn.profile.title" />} testId="sign-in-profile">
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.profile.body" />
      </p>
      {ready ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void submit(event)
          }}
          noValidate
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'signIn.profile.firstName' })}
              autoComplete="given-name"
              required
              maxLength={40}
              value={firstName}
              onChange={(event) => {
                setFirstName(event.target.value)
              }}
              {...(problem === 'invalid' && !PersonName.safeParse(firstName).success
                ? { error: intl.formatMessage({ id: 'signIn.profile.missing' }) }
                : {})}
              data-testid="sign-in-first-name"
            />
            <TextField
              label={intl.formatMessage({ id: 'signIn.profile.lastName' })}
              autoComplete="family-name"
              maxLength={40}
              value={lastName}
              onChange={(event) => {
                setLastName(event.target.value)
              }}
              data-testid="sign-in-last-name"
            />
          </div>
          <Button type="submit" fullWidth pending={busy} data-testid="sign-in-profile-save">
            <FormattedMessage id={busy ? 'signIn.profile.saving' : 'signIn.profile.save'} />
          </Button>
        </form>
      ) : (
        <div className="h-40 animate-pulse rounded-xl bg-surface" aria-hidden />
      )}
      {problem === 'failed' ? (
        <Notice tone="danger">
          <FormattedMessage id="signIn.failed" />
        </Notice>
      ) : null}
      <Notice>
        <FormattedMessage id="signIn.profile.added" />
      </Notice>
    </Frame>
  )
}
