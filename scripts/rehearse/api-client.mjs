/*
 * Talking to the API a rehearsal started on this machine, as the web app
 * does: through the web's origin, signed in by an emailed link that a
 * development build writes to its log. Shared by probe.mjs and
 * old-shapes.mjs. Each step is one JSON line; `failed()` says whether any
 * answer was not a success.
 */
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { URL } from 'node:url'

export function client(apiUrl, webUrl, logFile, tag) {
  const web = new URL(webUrl)
  const headers = {
    origin: web.origin,
    'x-forwarded-host': web.host,
    'x-forwarded-proto': web.protocol.replace(':', ''),
    'content-type': 'application/json',
  }
  let failed = false

  function logText() {
    try {
      return readFileSync(logFile, 'utf8')
    } catch {
      return ''
    }
  }

  async function call(path, body, cookie, method = 'POST') {
    const answer = await fetch(apiUrl + path, {
      method,
      headers: { ...headers, ...(cookie === undefined ? {} : { cookie }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await answer.text()
    return {
      status: answer.status,
      text: text.slice(0, 300),
      cookies: answer.headers.getSetCookie(),
    }
  }

  /**
   * One command as today's web app sends a signed-in person's: in a batch. The
   * API refuses a money command sent alone from the web (an older build's way,
   * `apps/api/src/http.ts`); the batch's one outcome stands for the answer.
   */
  async function sent(name, commandId, input, cookie) {
    const answer = await fetch(`${apiUrl}/api/v1/commands`, {
      method: 'POST',
      headers: { ...headers, cookie },
      body: JSON.stringify({ commands: [{ name, commandId, input }] }),
    })
    const text = await answer.text()
    const outcome = answer.status === 200 ? JSON.parse(text).outcomes?.[0] : undefined
    const status =
      outcome === undefined ? answer.status : outcome.outcome === 'applied' ? 200 : outcome.status
    return { status, text: text.slice(0, 300), cookies: answer.headers.getSetCookie() }
  }

  /** A file's bytes, as the web app sends them when no file store is configured. */
  async function put(path, bytes, contentType, cookie) {
    const answer = await fetch(apiUrl + path, {
      method: 'PUT',
      headers: { ...headers, 'content-type': contentType, cookie },
      body: bytes,
    })
    const text = await answer.text()
    return { status: answer.status, text: text.slice(0, 300) }
  }

  async function readWhole(path, body, cookie) {
    const answer = await fetch(apiUrl + path, {
      method: 'POST',
      headers: { ...headers, cookie },
      body: JSON.stringify(body),
    })
    const text = await answer.text()
    const ok = answer.status >= 200 && answer.status < 300
    return {
      status: answer.status,
      text: text.slice(0, 300),
      body: ok ? JSON.parse(text) : undefined,
    }
  }

  function say(step, answer) {
    const ok = answer.status >= 200 && answer.status < 300
    if (!ok) failed = true
    console.log(
      JSON.stringify({
        [tag]: step,
        status: answer.status,
        ok,
        ...(ok ? {} : { said: answer.text }),
      }),
    )
    return ok
  }

  /*
   * The emailed link's token: the first one the log gains after asking. An
   * emailed link is asked for at most once per address: the API allows one a
   * minute to an address. From one machine it allows five asks until a
   * minute passes with none, so an ask refused for that waits a minute and
   * asks again.
   */
  async function signIn(email) {
    const before = logText().length
    let asked = await call('/api/auth/sign-in/magic-link', { email })
    if (asked.status === 429) {
      await sleep(65_000)
      asked = await call('/api/auth/sign-in/magic-link', { email })
    }
    if (!say(`${email} asks for a link`, asked)) return undefined
    let token
    for (let attempt = 0; attempt < 40 && token === undefined; attempt++) {
      token = /#([A-Za-z0-9_-]{10,})/.exec(logText().slice(before))?.[1]
      if (token === undefined) await sleep(250)
    }
    if (token === undefined) {
      say(`${email} gets a link`, { status: 0, text: 'no link in the log' })
      return undefined
    }
    const verified = await call('/api/account/verify', { token })
    if (!say(`${email} signs in`, verified)) return undefined
    return verified.cookies.map((cookie) => cookie.split(';')[0]).join('; ')
  }

  /**
   * The Players of the account's groups, as a screen reads them: its groups
   * (`myGroups`), then each group's core subject.
   */
  async function playersOf(who, cookie) {
    const asked = await readWhole('/api/v1/queries/myGroups', { input: {} }, cookie)
    if (!say(`${who} reads their groups`, asked)) return undefined
    const groups = asked.body.result.groups.map((group) => group.groupId)
    if (groups.length === 0) return []
    const read = await readWhole(
      '/api/v1/subjects',
      { subjects: groups.slice(0, 20).map((group) => ({ key: `core:${group}` })) },
      cookie,
    )
    if (!say(`${who} reads the players`, read)) return undefined
    return read.body.subjects.flatMap((subject) =>
      subject.kind === 'whole' ? (subject.rows.players ?? []) : [],
    )
  }

  return {
    call,
    sent,
    put,
    readWhole,
    say,
    signIn,
    playersOf,
    failed: () => failed,
    fail: () => {
      failed = true
    },
  }
}
