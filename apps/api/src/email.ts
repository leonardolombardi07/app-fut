import { developmentBuild } from './build'
import { writeLine } from './context'

/*
 * Sending an email, behind one seam. Two adapters:
 *
 * - Resend, by its HTTP API (`RESEND_API_KEY`, `EMAIL_FROM`): one `fetch`
 *   from a Node function, no SDK and no SMTP connection to keep open.
 * - the development one, which writes the message to the server's log. Only
 *   in a development build of the API (`build:development`): a production
 *   build never has it, whatever is set.
 *
 * With neither, there is no email: the email way in is hidden and refused
 * (`auth.ts`), never silently logged.
 *
 * Off production, Resend itself mails only the addresses `EMAIL_TO_ONLY`
 * names, and nobody while it is unset. A preview or a deployment on a copy of
 * production's database holds real people's addresses: whoever reaches it may
 * type one, and the person must not be mailed. Fail closed, so a copy is safe
 * without anyone remembering a switch. A stand-in (`RESEND_API_URL`, a
 * rehearsal) reaches nobody and is not limited.
 */

export type Email = {
  to: string
  subject: string
  /** Plain text: a calm message with one link reads the same everywhere. */
  text: string
}

/** Raised when an email could not be handed over. Never carries the address or the text. */
export class EmailFailed extends Error {
  constructor(readonly status: number) {
    super(`The email provider answered ${String(status)}`)
    this.name = 'EmailFailed'
  }
}

function resendConfigured(): boolean {
  const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env
  return key !== undefined && key !== '' && from !== undefined && from !== ''
}

/** Raised when an address may not be mailed from here (`mayMail`). Never carries the address. */
export class EmailWithheld extends Error {
  constructor() {
    super('Not an address this deployment mails (EMAIL_TO_ONLY)')
    this.name = 'EmailWithheld'
  }
}

function production(): boolean {
  return process.env.VERCEL_ENV === 'production'
}

function standIn(): string | undefined {
  const other = process.env.RESEND_API_URL
  return other !== undefined && other !== '' && !production() ? other : undefined
}

/** The addresses `EMAIL_TO_ONLY` names, compared as sign-in compares them. */
function onlyTo(): Set<string> {
  return new Set(
    (process.env.EMAIL_TO_ONLY ?? '')
      .split(',')
      .map((address) => address.trim().toLowerCase())
      .filter((address) => address !== ''),
  )
}

/**
 * Whether this address may be mailed from here: always in production and to a
 * stand-in; elsewhere only when `EMAIL_TO_ONLY` names it. The development
 * adapter mails nobody, so it is not asked.
 */
export function mayMail(to: string): boolean {
  if (production() || standIn() !== undefined || emailWay() !== 'resend') return true
  return onlyTo().has(to.trim().toLowerCase())
}

/** Which adapter sends, if any. */
export function emailWay(): 'resend' | 'log' | null {
  if (resendConfigured()) return 'resend'
  return developmentBuild ? 'log' : null
}

/**
 * Where Resend's API is. Another address is taken only off production (a
 * stand-in that receives the message in a rehearsal): production always
 * talks to Resend itself.
 */
function resendUrl(): string {
  return standIn() ?? 'https://api.resend.com/emails'
}

/** How long the provider gets: the person is waiting on the page meanwhile. */
const sendWithin = 8000

/**
 * Hand one email over. Awaited by its caller: a serverless function may be
 * frozen as soon as it has answered. Throws `EmailFailed` when the provider
 * refuses, and whatever `fetch` throws when it cannot be reached.
 */
export async function sendEmail(email: Email): Promise<void> {
  const way = emailWay()
  if (way === null) throw new EmailFailed(503)
  if (way === 'log') {
    /* Development only: the one place a link is ever written to a log. */
    writeLine({
      level: 'info',
      event: 'email.development',
      subject: email.subject,
      text: email.text,
    })
    return
  }
  /* Checked here too, so no later caller can mail a real person from a copy. */
  if (!mayMail(email.to)) throw new EmailWithheld()
  const response = await fetch(resendUrl(), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY ?? ''}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email.to],
      subject: email.subject,
      text: email.text,
    }),
    signal: AbortSignal.timeout(sendWithin),
  })
  /* The answer's body may repeat the address: only the status is kept. */
  if (!response.ok) throw new EmailFailed(response.status)
}
