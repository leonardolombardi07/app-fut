import { returnSeconds } from '@repo/domain/wire'

/*
 * A claim link's secret, kept in this browser while its person signs in
 * first: in `localStorage`, never in a cookie, so no request carries it. Kept
 * as long as the `return-to` cookie that brings them back. The link in the
 * address bar always wins: a kept secret is read only when the page opens
 * with none, and it is forgotten once a link is in the address, used or
 * refused (`claim.tsx`).
 */

const key = 'claim-link'

/** Keep a secret for the quarter of an hour a sign-in may take. */
export function keepSecret(secret: string): void {
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ secret, until: Date.now() + returnSeconds * 1000 }),
    )
  } catch {
    /* Storage refused (a private window): the person opens the link again. */
  }
}

/** Forget the kept secret. */
export function forgetSecret(): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    /* Nothing was kept. */
  }
}

/** The secret kept while signing in, if it is still within its time. Empty on the server. */
export function keptSecret(): string {
  if (typeof window === 'undefined') return ''
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    if (typeof parsed !== 'object' || parsed === null) return ''
    const secret = 'secret' in parsed ? parsed.secret : undefined
    const until = 'until' in parsed ? parsed.until : undefined
    return typeof secret === 'string' && typeof until === 'number' && until > Date.now()
      ? secret
      : ''
  } catch {
    return ''
  }
}
