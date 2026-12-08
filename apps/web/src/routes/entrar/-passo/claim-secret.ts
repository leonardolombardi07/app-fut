import { useSyncExternalStore } from 'react'
import { returnSeconds } from '@repo/domain/wire'

/*
 * A claim link's secret, kept in this browser while its person signs in
 * first: in `localStorage`, never in a cookie, so no request carries it. Kept
 * as long as the `return-to` cookie that brings them back, and forgotten
 * once used.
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

function kept(): string {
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

function secretOf(): string {
  return window.location.hash.slice(1) || kept()
}

/* Read once per page load: neither source changes while the page is open. */
function never(): () => void {
  return function unsubscribe() {
    /* Nothing was subscribed to. */
  }
}

/** The secret in the address, or else the one kept while signing in. Empty on the server. */
export function useClaimSecret(): string {
  return useSyncExternalStore(never, secretOf, () => '')
}
