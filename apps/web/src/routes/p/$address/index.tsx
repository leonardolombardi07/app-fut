import { Link, Navigate, createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useSyncExternalStore } from 'react'
import { useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { DataGate, useMembershipsOf, useSessionAt, useViewer } from '@/lib/data'
import { cookieValue, returnCookie, returnPath, returnSeconds, viewerCookie } from '@/lib/data/wire'
import { pageHead } from '@/lib/head'
import { messageText } from '@/lib/messages'
import { dot } from '@/lib/punctuation'

/*
 * A pelada's address to share: `/p/{id}` or `/p/{slug}`, the id first. A
 * member of its group goes on to the pelada in the app; anyone else is sent to
 * sign in, and comes back here once signed in. A chat app fetching the link
 * gets a preview with the pelada's name and the brand, nothing more, and only
 * from the address its organizers chose: an id or an address that is not one
 * answers with the generic page. A pelada is not public, so nothing else of
 * it is in the page, and the address is kept out of search results.
 */
export const Route = createFileRoute('/p/$address/')({
  ssr: 'data-only',
  loader: async ({ params }) => {
    /*
     * Only where the page is first served, with the request's cookie: the
     * browser build drops this branch and the server code with it. Within
     * the app, the page finds the pelada in the person's own data instead.
     */
    if (!import.meta.env.SSR || import.meta.env.VITE_PROTOTYPE !== '0') return { title: null }
    const [{ getRequest }, { sessionLanding }] = await Promise.all([
      import('@tanstack/react-start/server'),
      import('@/lib/server/preview'),
    ])
    const landing = await sessionLanding(getRequest(), params.address)
    if (landing.kind === 'member') {
      throw redirect({ to: '/app/pelada/$sessionId', params: { sessionId: landing.sessionId } })
    }
    if (landing.kind === 'moved') {
      throw redirect({ to: '/p/$address', params: { address: landing.address } })
    }
    return { title: landing.title ?? null }
  },
  head: ({ params, loaderData }) => {
    const title = loaderData?.title
    return pageHead({
      title: 'meta.public.session.title',
      description: 'meta.public.session.description',
      path: `/p/${params.address}`,
      hidden: true,
      shared:
        title === null || title === undefined
          ? null
          : {
              title: `${title}${dot}${messageText('app.name')}`,
              description: messageText('meta.public.session.description'),
              path: `/p/${params.address}`,
            },
    })
  },
  component: PeladaAddress,
})

/* A cookie changes only by loading a page, so there is nothing to listen to. */
function never(): () => void {
  return function unsubscribe() {
    /* Nothing was subscribed to. */
  }
}

function hasSession(): boolean {
  return cookieValue(document.cookie, viewerCookie) !== undefined
}

function PeladaAddress() {
  /* Read in the browser only: the server renders nothing of the body. */
  const signedIn = useSyncExternalStore(never, hasSession, () => false)
  /* The prototype is always someone (its personas); the real build may be no one. */
  if (import.meta.env.VITE_PROTOTYPE === '0' && !signedIn) return <SignInFirst />
  return (
    <DataGate>
      <Found />
    </DataGate>
  )
}

/** To sign in, remembering this address to come back to. */
function SignInFirst() {
  const { address } = Route.useParams()
  useEffect(() => {
    const path = returnPath(`/p/${address}`)
    if (path === undefined) return
    document.cookie = `${returnCookie}=${encodeURIComponent(path)}; Path=/; Max-Age=${String(returnSeconds)}; SameSite=Lax`
  }, [address])
  return <Navigate to="/entrar" replace />
}

/**
 * The pelada, if the person is in its group: theirs to open, or not one of
 * theirs. Membership is checked here too because the data a person reads is
 * not yet scoped to their groups.
 */
function Found() {
  const { address } = Route.useParams()
  const session = useSessionAt(address)?.row
  const memberships = useMembershipsOf(useViewer().playerId)
  const member = session !== undefined && memberships.some((row) => row.groupId === session.groupId)
  if (session === undefined || !member) return <NotYours />
  return <Navigate to="/app/pelada/$sessionId" params={{ sessionId: session.id }} replace />
}

function NotYours() {
  const intl = useIntl()
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-6 md:max-w-2xl">
      <EmptyState
        title={intl.formatMessage({ id: 'session.address.missing' })}
        description={intl.formatMessage({ id: 'session.address.missing.hint' })}
        action={
          <Link to="/app" className={buttonClass({ size: 'court' })} data-testid="address-open-app">
            {intl.formatMessage({ id: 'session.address.openApp' })}
          </Link>
        }
      />
    </main>
  )
}
