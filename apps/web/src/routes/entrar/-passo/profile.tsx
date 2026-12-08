import { BirthDate, Instant, PersonName, signUpAgeOf } from '@repo/domain'
import { useEffect, useState, type SubmitEvent } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { accountState, createProfile, goTo } from '../-shared/account-api'
import { Frame, Notice } from '../-shared/frame'
import { SignedInAs } from '../-shared/signed-in-as'

type Problem = 'invalid' | 'missing' | 'implausible' | 'failed'

/** What a birth date typed here is, read the way the server reads it (`signUpAgeOf`). */
function ageOf(value: string): ReturnType<typeof signUpAgeOf> | 'missing' {
  if (value === '') return 'missing'
  const date = BirthDate.safeParse(value)
  if (!date.success || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'implausible'
  return signUpAgeOf(date.data, Instant.parse(new Date().toISOString()))
}

/**
 * `/entrar/perfil`: an account with no player yet says its name and birth
 * date and gets a player of its own, an adult or a minor as the date says.
 * Under `youngestSignUpAge` it stops on a page that says why: a child's
 * account needs a parent, which is not built. Someone an organizer already
 * added should not make a player: the page says how to claim that profile
 * instead (a link from the organizer), since merging two players is not built.
 * Where sign-up is by invitation, that link is the only way in, and the page
 * says so instead of asking a name.
 */
export function Profile() {
  const intl = useIntl()
  const [email, setEmail] = useState<string | undefined>(undefined)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [child, setChild] = useState(false)
  const [inviteOnly, setInviteOnly] = useState(false)
  const [problem, setProblem] = useState<Problem | undefined>(undefined)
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
      setEmail(answer.body.account.email)
      setInviteOnly(answer.body.signUp === 'invite')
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
    const age = ageOf(birthDate)
    if (age === 'missing' || age === 'implausible') {
      setProblem(age)
      return
    }
    if (age === 'child') {
      setChild(true)
      return
    }
    setBusy(true)
    setProblem(undefined)
    const answer = await createProfile({
      firstName: first.data,
      ...(last?.success === true ? { lastName: last.data } : {}),
      birthDate,
    })
    if (answer.ok) {
      goTo(answer.body.next)
      return
    }
    setBusy(false)
    if (answer.code === 'hasPlayer') goTo('/app')
    else if (answer.code === 'child') setChild(true)
    else if (answer.code === 'inviteOnly') setInviteOnly(true)
    else setProblem(answer.status === 400 ? 'invalid' : 'failed')
  }

  if (child) {
    return (
      <Frame title={<FormattedMessage id="signIn.child.title" />} testId="sign-in-child">
        <p className="text-lg text-text-muted">
          <FormattedMessage id="signIn.child.body" />
        </p>
        <a
          href="/sair"
          className={buttonClass({ variant: 'secondary', fullWidth: true })}
          data-testid="sign-in-child-leave"
        >
          <FormattedMessage id="signIn.leave" />
        </a>
      </Frame>
    )
  }

  if (inviteOnly) {
    return (
      <Frame title={<FormattedMessage id="signIn.invite.title" />} testId="sign-in-invite">
        <p className="text-lg text-text-muted">
          <FormattedMessage id="signIn.invite.body" />
        </p>
        {email === undefined ? null : <SignedInAs email={email} />}
        <a
          href="/sair"
          className={buttonClass({ variant: 'secondary', fullWidth: true })}
          data-testid="sign-in-invite-leave"
        >
          <FormattedMessage id="signIn.leave" />
        </a>
      </Frame>
    )
  }

  return (
    <Frame title={<FormattedMessage id="signIn.profile.title" />} testId="sign-in-profile">
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.profile.body" />
      </p>
      {email === undefined ? null : <SignedInAs email={email} />}
      {email !== undefined ? (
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
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'signIn.profile.birthDate' })}
            help={intl.formatMessage({ id: 'signIn.profile.birthDate.help' })}
            autoComplete="bday"
            required
            value={birthDate}
            onChange={(event) => {
              setBirthDate(event.target.value)
            }}
            {...(problem === 'missing' || problem === 'implausible'
              ? {
                  error: intl.formatMessage({
                    id:
                      problem === 'missing'
                        ? 'signIn.profile.birthDate.missing'
                        : 'signIn.profile.birthDate.invalid',
                  }),
                }
              : {})}
            data-testid="sign-in-birth-date"
          />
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
