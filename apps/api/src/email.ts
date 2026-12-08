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
  const other = process.env.RESEND_API_URL
  if (other !== undefined && other !== '' && process.env.VERCEL_ENV !== 'production') return other
  return 'https://api.resend.com/emails'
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
