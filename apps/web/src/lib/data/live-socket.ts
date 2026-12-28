import { apiPaths, Signal, SignalsConnection, socketGraceMs } from '@repo/domain'
import { listenToFakeVendor } from './fake-vendor'
import { heard, onHeard, setLiveSocket, socketTold } from './live'
import { inUse, onReturn, untilRestTurn } from './pace'
import { countOwnSignal } from './subjects/counters'
import { apiFetch, currentClientId, publicAddress, publicChannelQuery, signedIn } from './real-api'

/*
 * The vendor's socket (docs/design/data-loading.md sections 7 and 17): the
 * page asks the API how to listen (`GET /api/v1/signals`), connects to AWS
 * AppSync Events with the token the API signed, and subscribes to exactly the
 * channels the token names. Each signal is `heard`, and the change feed is
 * asked at once, so today's lists and the subjects both catch up; while the
 * socket is open the feed only polls as a fallback (`liveSocketTells`).
 *
 * The trial of 2026-12-11 decided two rules. AppSync checks the token only
 * when connecting and subscribing, never closing a connection whose token
 * ended: so every new token is a new connection, or a person removed from a
 * group would keep hearing it. And a phone's browser drops the socket in the
 * background: so the page reconnects when it comes back, and asks the feed
 * what it missed. A vendor `none` opens nothing. `fake` (local runs only)
 * listens to the other tabs of this browser instead (`fake-vendor.ts`).
 *
 * Every signal the socket delivers, this page's own included, is noted
 * (`socketTold`): the poll compares it with what moved, and a socket that
 * subscribed but does not tell is deaf (section 17). A new connection starts
 * that comparison again, so the feed is asked just before each renewal too:
 * on a page at rest that is the one ask that judges the old connection.
 */

/** A new token is asked at the clock's next turn (`untilRestTurn`), and at the latest this long before the old one ends. */
const renewBefore = 60_000
/** The shortest wait before renewing, whatever the clocks say. */
const renewAtLeast = 10_000
/** From asking the feed about the old connection to replacing it: the answer (a sleeping database wakes for it), then the socket's grace. */
const judgeFor = socketGraceMs + 10_000
/** The longest wait between two tries after failures. */
const longestBackoff = 60_000
/** Tries in a row that failed before a page at rest waits for its next turn (`pace.ts`). */
const quickTries = 6
/** AppSync's own wait without a keep-alive, when the ack does not say it. */
const defaultKeepAlive = 300_000
/** An ack or a subscribe answer that does not come in this long is a failure. */
const answerWithin = 10_000

type Appsync = Extract<SignalsConnection, { vendor: 'appsync' }>
type Fake = Extract<SignalsConnection, { vendor: 'fake' }>

function base64url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function numberIn(value: unknown, key: string): number | undefined {
  if (typeof value !== 'object' || value === null || !(key in value)) return undefined
  const found: unknown = Reflect.get(value, key)
  return typeof found === 'number' && Number.isFinite(found) ? found : undefined
}

function stringIn(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null || !(key in value)) return undefined
  const found: unknown = Reflect.get(value, key)
  return typeof found === 'string' ? found : undefined
}

/** What the vendor's message is, read without trusting it. */
function parseMessage(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** The signal inside a `data` message: AppSync carries each published event as a JSON string. */
function signalOf(event: unknown): Signal | undefined {
  const parsed = Signal.safeParse(typeof event === 'string' ? parseMessage(event) : event)
  return parsed.success ? parsed.data : undefined
}

/** The person's own subject (`me:<id>`), from the person channel the token names. */
function ownSubjectOf(connection: Appsync | Fake): string | undefined {
  const id = connection.channels.find((one) => one.channel.kind === 'person')?.channel.id
  return id === undefined ? undefined : `me:${id}`
}

let started = false

/**
 * Listen through the vendor, if the API names one. `askFeed` asks the change
 * feed at once: on every signal, and each time the socket is (re)subscribed,
 * for whatever moved while it was not. Safe to call many times.
 */
export function startLiveSocket(askFeed: () => void): void {
  if (started || typeof window === 'undefined' || typeof WebSocket === 'undefined') return
  /* A visitor hears only a public page's channel; anywhere else a refused ask would read as a lost session. */
  if (!signedIn() && publicAddress() === undefined) return
  started = true

  let socket: WebSocket | undefined
  /** Listening to the fake vendor (local runs): how to stop. */
  let fake: (() => void) | undefined
  let renewTimer: number | undefined
  let retryTimer: number | undefined
  let keepAliveTimer: number | undefined
  let failures = 0
  /** Bumped on every new connection: an old socket's late events change nothing. */
  let generation = 0
  /** Our own person channel's subject (`me:<id>`): when it moves, a membership may have changed. */
  let ownSubject: string | undefined
  let stopped = false
  /** The championship page the token was asked on: another page asks for its own channel. */
  let askedOn: string | undefined

  function clearTimers(): void {
    if (renewTimer !== undefined) window.clearTimeout(renewTimer)
    if (retryTimer !== undefined) window.clearTimeout(retryTimer)
    if (keepAliveTimer !== undefined) window.clearTimeout(keepAliveTimer)
    renewTimer = undefined
    retryTimer = undefined
    keepAliveTimer = undefined
  }

  function close(): void {
    generation += 1
    const old = socket
    socket = undefined
    fake?.()
    fake = undefined
    setLiveSocket(false)
    if (old !== undefined && old.readyState <= WebSocket.OPEN) old.close(1000)
  }

  /** After a failure: try again later, doubling, and only while the page is on screen; each try asks the database. */
  function retry(): void {
    close()
    if (stopped) return
    failures += 1
    const wait =
      failures > quickTries && !inUse()
        ? untilRestTurn(Date.now())
        : Math.min(longestBackoff, 1000 * 2 ** Math.min(failures, 6))
    if (retryTimer !== undefined) window.clearTimeout(retryTimer)
    retryTimer = window.setTimeout(() => {
      retryTimer = undefined
      if (!document.hidden) void connect()
    }, wait)
  }

  /** A new token and a new connection: the old one is closed first (its token is never renewed in place). */
  async function connect(): Promise<void> {
    if (stopped) return
    clearTimers()
    close()
    const mine = generation
    askedOn = publicAddress()
    /* Off a public page a visitor has nothing to hear, and a refusal would read as a lost session. */
    if (!signedIn() && askedOn === undefined) return
    let answer: SignalsConnection | undefined
    try {
      const response = await apiFetch(`${apiPaths.signals}${publicChannelQuery('?')}`)
      /* Signed out meanwhile: `apiFetch` handled it; nothing more to hear. */
      if (response.status === 401 || response.status === 403) {
        stopped = true
        return
      }
      const parsed = response.ok ? SignalsConnection.safeParse(await response.json()) : undefined
      answer = parsed?.success === true ? parsed.data : undefined
    } catch {
      answer = undefined
    }
    if (mine !== generation || stopped) return
    if (answer === undefined) {
      retry()
      return
    }
    /* No vendor here: the poll is all there is, at its own pace. */
    if (answer.vendor === 'none') {
      stopped = true
      return
    }
    if (answer.vendor === 'fake') openFake(answer)
    else open(answer)
  }

  /**
   * The token is about to end. A hidden page lets the socket go instead of
   * asking for another: coming back on screen connects and asks what it missed.
   */
  function renew(): void {
    if (document.hidden) {
      close()
      return
    }
    askFeed()
    renewTimer = window.setTimeout(() => {
      renewTimer = undefined
      void connect()
    }, judgeFor)
  }

  /** The channels the token names are heard: renew before it ends, and ask what moved meanwhile. */
  function subscribed(expiresAt: string): void {
    failures = 0
    setLiveSocket(true)
    /* Whatever moved before the socket could hear it. */
    askFeed()
    const ends = Date.parse(expiresAt)
    const wait = Number.isFinite(ends)
      ? Math.max(renewAtLeast, Math.min(ends - Date.now() - renewBefore, untilRestTurn(Date.now())))
      : renewAtLeast
    if (renewTimer !== undefined) window.clearTimeout(renewTimer)
    renewTimer = window.setTimeout(() => {
      renewTimer = undefined
      renew()
    }, wait)
  }

  /** A signal the socket delivered: noted, then heard unless it is this page's own write coming back. */
  function delivered(signal: Signal): void {
    socketTold(signal.subject, signal.version)
    /* This page's own writes come back through their `wrote`: only timed. */
    if (signal.origin === currentClientId()) {
      countOwnSignal(signal.subject, signal.version)
      return
    }
    heard([{ subject: signal.subject, version: signal.version }])
    askFeed()
  }

  function openFake(connection: Fake): void {
    ownSubject = ownSubjectOf(connection)
    fake = listenToFakeVendor(delivered)
    subscribed(connection.expiresAt)
  }

  function open(connection: Appsync): void {
    const mine = generation
    const auth = { host: connection.host, Authorization: connection.token }
    ownSubject = ownSubjectOf(connection)
    const next = new WebSocket(connection.url, [
      'aws-appsync-event-ws',
      `header-${base64url(JSON.stringify(auth))}`,
    ])
    socket = next
    const waiting = new Set<string>()
    let keepAliveFor = defaultKeepAlive
    let acked = false
    const ackTimer = window.setTimeout(() => {
      if (mine === generation && !acked) retry()
    }, answerWithin)

    function watchKeepAlive(): void {
      if (keepAliveTimer !== undefined) window.clearTimeout(keepAliveTimer)
      keepAliveTimer = window.setTimeout(() => {
        if (mine === generation) retry()
      }, keepAliveFor)
    }

    next.addEventListener('open', () => {
      if (mine === generation) next.send(JSON.stringify({ type: 'connection_init' }))
    })
    next.addEventListener('close', () => {
      window.clearTimeout(ackTimer)
      /* Closed by us (a new token, the page going) changes nothing; closed by them is a reconnect. */
      if (mine !== generation) return
      setLiveSocket(false)
      if (document.hidden) close()
      else retry()
    })
    next.addEventListener('message', (message: MessageEvent<unknown>) => {
      if (mine !== generation || typeof message.data !== 'string') return
      const data = parseMessage(message.data)
      const type = stringIn(data, 'type')
      if (type === 'connection_ack') {
        acked = true
        window.clearTimeout(ackTimer)
        keepAliveFor = numberIn(data, 'connectionTimeoutMs') ?? defaultKeepAlive
        watchKeepAlive()
        connection.channels.forEach((one, index) => {
          const id = `s${String(index)}`
          waiting.add(id)
          next.send(
            JSON.stringify({ type: 'subscribe', id, channel: one.name, authorization: auth }),
          )
        })
        if (waiting.size === 0) subscribed(connection.expiresAt)
      } else if (type === 'ka') {
        watchKeepAlive()
      } else if (type === 'subscribe_success') {
        const id = stringIn(data, 'id')
        if (id !== undefined && waiting.delete(id) && waiting.size === 0) {
          subscribed(connection.expiresAt)
        }
      } else if (type === 'subscribe_error' || type === 'connection_error' || type === 'error') {
        /* A channel refused means the token and the memberships disagree: ask for a new token. */
        retry()
      } else if (type === 'data') {
        const event: unknown =
          typeof data === 'object' && data !== null ? Reflect.get(data, 'event') : undefined
        const signal = signalOf(event)
        if (signal !== undefined) delivered(signal)
      }
    })
  }

  function backOnScreen(): void {
    if (stopped || document.hidden) return
    /* Back on screen, online or touched after a rest, with no socket: a new connection, and a new token with it. */
    if (fake === undefined && (socket === undefined || socket.readyState > WebSocket.OPEN)) {
      failures = 0
      void connect()
    }
  }

  /* The person's own subject moved (a membership may have changed): their channels may have too. */
  onHeard((told) => {
    if (stopped || (socket === undefined && fake === undefined)) return
    if (told.kind === 'moved' && told.moved.some((one) => one.subject === ownSubject)) {
      void connect()
    }
  })
  document.addEventListener('visibilitychange', backOnScreen)
  window.addEventListener('online', backOnScreen)
  onReturn(backOnScreen)
  window.addEventListener('pagehide', close)
  /*
   * Moving within the app to another championship's page, or off one, asks
   * for the channels of where the page is now. A comparison of the path,
   * once a second: the router is not this module's to listen to.
   */
  window.setInterval(() => {
    if (!stopped && !document.hidden && publicAddress() !== askedOn) void connect()
  }, 1000)
  void connect()
}
