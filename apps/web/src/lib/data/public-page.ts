import { publicResources } from '@repo/domain'
import { useEffect } from 'react'
import { refresh } from './collections'
import { prototypeEnabled } from './prototype'
import { signedIn } from './real-api'

/*
 * On a championship's public page the API adds what a visitor reads there to
 * a signed-in person's own rows (`x-public-competition`). Those rows are the
 * visitor's version: every player in them has a `withheld` account and age
 * band, nothing true about them but a name. So they live only while the page is open: once the person leaves it
 * in the app (a link, the back button), the public lists are read again
 * without the address, and only their own rows remain. A reload starts clean
 * anyway.
 */
export function useVisitorRowsLeaveWithPage(): void {
  useEffect(() => {
    if (prototypeEnabled) return
    return () => {
      /* After the router has moved the address, so the read goes without the page's. */
      setTimeout(() => {
        if (signedIn()) void refresh(publicResources).catch(() => undefined)
      }, 0)
    }
  }, [])
}
