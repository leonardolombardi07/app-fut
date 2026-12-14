import { createHash, createHmac, randomUUID } from 'node:crypto'
import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { genericOAuth, magicLink, type GenericOAuthConfig } from 'better-auth/plugins'
import { confirmPath, cookieValue, returnCookie, travelPath } from '@repo/domain/wire'
import { authDatabase } from './auth-database'
import {
  authAccount,
  authOauthAccessToken,
  authOauthClient,
  authOauthClientAssertion,
  authOauthClientResource,
  authOauthConsent,
  authOauthRefreshToken,
  authOauthResource,
  authRateLimit,
  authSession,
  authUser,
  authVerification,
} from './auth-schema'
import { callerHeader } from './caller'
import { describeError, note, writeLine } from './context'
import { emailWay, mayMail, sendEmail } from './email'
import { messageText as text } from './messages'
import { agentPlugins, providerOptions, resourceOf, unusedOauthPaths } from './oauth'
import { database, whole } from './sql'

/*
 * Sign-in: Better Auth, inside this server and in the same Postgres
 * (docs/backend.md, package 6). It proves one thing, "this person holds this
 * email address", by a link sent to it or by a provider that vouches for it.
 * Which player an account acts as is the app's own business (`account.ts`).
 *
 * Decisions made here, each for a reason:
 *
 * - **One person, one account, by verified email.** A provider's sign-in
 *   joins an existing account only when the provider itself says the address
 *   is verified, and an account is never created from an address nobody
 *   verified. No provider is trusted beyond that, and two different
 *   addresses are never joined. A provider declared only by the environment
 *   (`OIDC_*`) may make accounts but join an existing one only for the
 *   domains `OIDC_LINK_DOMAINS` names: whoever runs such a provider could
 *   otherwise call any address verified.
 * - **The link in the email is ours**: it opens a page with one button
 *   (`/entrar/confirmar`), and only that button spends it, by a `POST` of
 *   ours whose origin is checked (`verifyLink` in `account.ts`); Better
 *   Auth's own `GET` for it is shut, so no other site can sign a visitor in
 *   to an account of its choosing. A mail scanner that fetches links does
 *   not use it up either. Its secret travels in the address's fragment,
 *   which no server or log ever sees, and only its hash is stored.
 * - **Addresses come from configuration** (`authConfig`), never from the
 *   request's `Host`: the link in an email and the address a provider sends
 *   people back to cannot be steered by whoever makes the request.
 * - **A session lasts 60 days from sign-in and is never extended.** `actorOf`
 *   cannot set the cookie an extension would need, and nothing else is asked
 *   on every visit; signing in again is one email or one tap.
 */

/** How long an emailed link works, in seconds. */
export const linkSeconds = 600
/** How long a session lasts from sign-in. */
const sessionSeconds = 60 * 60 * 24 * 60

/** At most one email a minute, five an hour and ten a day to one address, whoever asks. */
const addressLimits = [
  { seconds: 60, max: 1 },
  { seconds: 3600, max: 5 },
  { seconds: 86400, max: 10 },
] as const

type Configured = {
  /**
   * The public origin people use: emailed links, providers' return
   * addresses and the pages sign-in sends people to are built on it. It is
   * the web app's address even when this code runs elsewhere behind it.
   */
  url: string
  secret: string
  /** Where Better Auth's routes are mounted under `url`. */
  basePath: string
  /** Origins whose pages may write to sign-in and the account: `url`'s own, and any added. */
  trustedOrigins: string[]
  /** The cookie's domain; `undefined` keeps it to the exact host that set it. */
  cookieDomain: string | undefined
  /** Emails sent in all, at most, per hour and per day: cost and the sender's name. */
  emailsPerHour: number
  emailsPerDay: number
  /**
   * What an agent's token may be for (RFC 8707): the MCP endpoint through
   * the web app (`url`), and at the API's own public address when there is
   * one (`API_PUBLIC_URL`). The issuer is always `url` plus `basePath`.
   */
  agentResources: string[]
}

function list(name: string): string[] {
  return (env(name) ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
}

function count(name: string, fallback: number): number {
  const value = Number(env(name))
  return Number.isInteger(value) && value > 0 ? value : fallback
}

/**
 * Where sign-in lives and what signs its cookies, or `null` when either is
 * missing: then nobody signs in and nothing here is offered. The address is
 * always `AUTH_URL`, the web app's: the API's own address (where Vercel's
 * variables point) is not where people are. Everything about where this runs
 * and whom it trusts is read here, and only here.
 */
export function authConfig(): Configured | null {
  const secret = env('AUTH_SECRET')
  if (secret === undefined || secret.length < 32) return null
  const url = env('AUTH_URL')?.replace(/\/+$/, '')
  if (url === undefined || !URL.canParse(url)) return null
  const added = list('AUTH_TRUSTED_ORIGINS').filter((origin) => /^https?:\/\/[^/]+$/.test(origin))
  /* The API's own address, for a connector given it instead of the web app's: optional. */
  const own = env('API_PUBLIC_URL')?.replace(/\/+$/, '')
  const resources = [resourceOf(url)]
  if (own !== undefined && URL.canParse(own) && !resources.includes(resourceOf(own))) {
    resources.push(resourceOf(own))
  }
  return {
    url,
    secret,
    /* Where the route that hands requests to `handleAuth` is mounted; it moves with that route. */
    basePath: '/api/auth',
    trustedOrigins: [new URL(url).origin, ...added],
    cookieDomain: env('AUTH_COOKIE_DOMAIN'),
    emailsPerHour: count('AUTH_EMAILS_PER_HOUR', 500),
    emailsPerDay: count('AUTH_EMAILS_PER_DAY', 2000),
    agentResources: resources,
  }
}

function env(name: string): string | undefined {
  const value = process.env[name]
  return value === undefined || value === '' ? undefined : value
}

/*
 * The providers, declared once. Adding one is an entry here plus its secrets
 * in the environment: the screens draw their buttons from `signInWays`, and
 * the routes are Better Auth's own (`/api/auth/callback/{id}`). An entry
 * whose secrets are absent is not offered.
 */
type Provider = {
  id: string
  /** As the provider writes its own name: not translated. */
  name: string
} & (
  | {
      /** One of Better Auth's built-in providers, by its key in `socialProviders`. */
      kind: 'social'
      options: () => { clientId: string; clientSecret: string; prompt?: 'select_account' } | null
    }
  | {
      /** Any OpenID Connect provider, by its discovery document. */
      kind: 'oidc'
      options: () => GenericOAuthConfig | null
    }
)

function secretsOf(idName: string, secretName: string) {
  const clientId = env(idName)
  const clientSecret = env(secretName)
  return clientId === undefined || clientSecret === undefined ? null : { clientId, clientSecret }
}

function declaredProviders(): Provider[] {
  const providers: Provider[] = [
    {
      id: 'google',
      name: 'Google',
      kind: 'social',
      options() {
        const secrets = secretsOf('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET')
        /* Always asks which account: a shared phone must not sign the last person in again. */
        return secrets === null ? null : { ...secrets, prompt: 'select_account' }
      },
    },
  ]
  /*
   * One more, named wholly by the environment: any OpenID Connect provider,
   * without a change to the code. A provider that deserves its own entry
   * (Apple, Microsoft) is added above instead.
   */
  const id = env('OIDC_ID')
  const discoveryUrl = env('OIDC_DISCOVERY_URL')
  if (
    id !== undefined &&
    discoveryUrl !== undefined &&
    /^[a-z][a-z0-9-]{1,30}$/.test(id) &&
    !providers.some((provider) => provider.id === id)
  ) {
    providers.push({
      id,
      name: env('OIDC_NAME') ?? id,
      kind: 'oidc',
      options() {
        const secrets = secretsOf('OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET')
        return secrets === null
          ? null
          : { providerId: id, discoveryUrl, ...secrets, scopes: ['openid', 'email', 'profile'] }
      },
    })
  }
  return providers
}

/** The ways in that are configured here: what `/entrar` draws. */
export type SignInWays = { email: boolean; providers: { id: string; name: string }[] }

export function signInWays(): SignInWays {
  if (authConfig() === null) return { email: false, providers: [] }
  return {
    email: emailWay() !== null,
    providers: declaredProviders()
      .filter((provider) => provider.options() !== null)
      .map(({ id, name }) => ({ id, name })),
  }
}

/** A keyed hash of an address: what the per-address limit counts, never the address. */
function addressHash(secret: string, email: string): string {
  return createHmac('sha256', secret).update(email.trim().toLowerCase()).digest('hex')
}

/** Any fixed number: the lock every email's count takes, so two asks cannot both pass. */
const emailLock = 640_006

/**
 * Whether one more email may go now, to this address and in all; counted
 * when it may. One transaction under one lock: sends are few, and the counts
 * must not be read twice before either is written.
 */
async function emailAllowed(
  config: Configured,
  email: string,
): Promise<'ok' | 'addressLimited' | 'totalLimited'> {
  const hash = addressHash(config.secret, email)
  return await database().transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [emailLock])
    /* What no limit looks at any more goes first: one indexed delete. */
    await tx.query(`DELETE FROM auth_email_sends WHERE at < now() - interval '1 day'`)
    const [counts] = await tx.query(
      `SELECT count(*) FILTER (WHERE address_hash = $1 AND at > now() - interval '1 minute') AS minute,
              count(*) FILTER (WHERE address_hash = $1 AND at > now() - interval '1 hour') AS hour,
              count(*) FILTER (WHERE address_hash = $1) AS day,
              count(*) FILTER (WHERE at > now() - interval '1 hour') AS all_hour,
              count(*) AS all_day
       FROM auth_email_sends`,
      [hash],
    )
    if (counts === undefined) return 'totalLimited'
    const [minute, hour, day] = addressLimits
    if (
      whole(counts, 'minute') >= minute.max ||
      whole(counts, 'hour') >= hour.max ||
      whole(counts, 'day') >= day.max
    ) {
      return 'addressLimited'
    }
    if (
      whole(counts, 'all_hour') >= config.emailsPerHour ||
      whole(counts, 'all_day') >= config.emailsPerDay
    ) {
      return 'totalLimited'
    }
    await tx.query('INSERT INTO auth_email_sends (id, address_hash) VALUES ($1, $2)', [
      randomUUID(),
      hash,
    ])
    return 'ok'
  })
}

/** The message that carries a sign-in link: calm, short, and nothing else in it. */
function linkEmail(link: string): { subject: string; text: string } {
  return {
    subject: text('signIn.email.subject'),
    text: [
      text('signIn.email.intro'),
      '',
      link,
      '',
      text('signIn.email.expiry'),
      text('signIn.email.ignore'),
      '',
      text('app.name'),
    ].join('\n'),
  }
}

function build(config: Configured) {
  const providers = declaredProviders()
  const socialProviders: NonNullable<BetterAuthOptions['socialProviders']> = {}
  const oidc: GenericOAuthConfig[] = []
  for (const provider of providers) {
    if (provider.kind === 'social') {
      const options = provider.options()
      if (options !== null) Object.assign(socialProviders, { [provider.id]: options })
    } else {
      const options = provider.options()
      if (options !== null) oidc.push(options)
    }
  }
  return betterAuth({
    baseURL: config.url,
    basePath: config.basePath,
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    database: drizzleAdapter(authDatabase(), {
      provider: 'pg',
      schema: {
        user: authUser,
        session: authSession,
        account: authAccount,
        verification: authVerification,
        rateLimit: authRateLimit,
        oauthClient: authOauthClient,
        oauthResource: authOauthResource,
        oauthClientResource: authOauthClientResource,
        oauthRefreshToken: authOauthRefreshToken,
        oauthAccessToken: authOauthAccessToken,
        oauthConsent: authOauthConsent,
        oauthClientAssertion: authOauthClientAssertion,
      },
    }),
    user: {
      additionalFields: {
        /* The account's Person (docs/design/person-player.md): written from P2, read since P1. */
        personId: { type: 'string', required: false, input: false },
      },
      /*
       * A provider named only by the environment joins an existing account
       * only for the domains it is trusted with (`OIDC_LINK_DOMAINS`); by
       * default it may only make new ones.
       */
      validateUserInfo({ user, source }) {
        const provider = source.oauth?.providerId
        if (source.action !== 'link-account' || provider === undefined) return
        if (!oidc.some((entry) => entry.providerId === provider)) return
        const domain = user.email?.split('@').at(-1)?.toLowerCase() ?? ''
        if (
          list('OIDC_LINK_DOMAINS')
            .map((d) => d.toLowerCase())
            .includes(domain)
        )
          return
        return { error: 'account_not_linked' }
      },
    },
    session: { expiresIn: sessionSeconds, disableSessionRefresh: true },
    account: {
      /* The default rule, spelled out: joined only on a provider-verified, equal address. */
      accountLinking: { enabled: true, trustedProviders: [], allowDifferentEmails: false },
    },
    socialProviders,
    /* Only the ways in that exist here; everything else Better Auth can do stays shut. */
    disabledPaths: [
      '/sign-up/email',
      '/sign-in/email',
      '/request-password-reset',
      '/reset-password',
      '/change-password',
      '/set-password',
      '/change-email',
      '/update-user',
      '/delete-user',
      '/send-verification-email',
      '/verify-email',
      '/link-social',
      '/unlink-account',
      '/list-accounts',
      /* These hand session tokens to the page: `account.ts` lists and ends sessions by id instead. */
      '/list-sessions',
      '/revoke-session',
      '/revoke-sessions',
      '/revoke-other-sessions',
      '/refresh-token',
      '/get-access-token',
      '/account-info',
      /* Hands the session's token to the page; the server asks Better Auth directly instead. */
      '/get-session',
      /* Spent only through `account.ts`, by a `POST` of our own pages (see above). */
      '/magic-link/verify',
      /* OAuth for agents uses authorize, token, register, revoke and consent only (`oauth.ts`). */
      ...unusedOauthPaths,
    ],
    rateLimit: {
      /* On in every build, and in the database: a serverless instance remembers nothing. */
      enabled: true,
      storage: 'database',
      window: 60,
      max: 120,
      customRules: {
        '/sign-in/social': { window: 60, max: 10 },
        '/callback/*': { window: 60, max: 20 },
      },
    },
    advanced: {
      useSecureCookies: config.url.startsWith('https://'),
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', path: '/' },
      ...(config.cookieDomain === undefined
        ? {}
        : { crossSubDomainCookies: { enabled: true, domain: config.cookieDomain } }),
      /* One address the API vouches for (`caller.ts`); none, and every such caller shares a bucket. */
      ipAddress: { ipAddressHeaders: [callerHeader] },
    },
    telemetry: { enabled: false },
    logger: {
      level: 'warn',
      /* Its own words only: what it adds after them may hold an address or a token. */
      log(level, message) {
        writeLine({ level, event: 'auth.log', message: message.slice(0, 300) })
      },
    },
    onAPIError: { errorURL: `${config.url}/entrar?erro=conta` },
    databaseHooks: {
      user: {
        create: {
          /* No account from an address nobody verified: it could be someone else's. */
          before: (user) => Promise.resolve(user.emailVerified),
        },
      },
      account: {
        create: {
          /* The provider's tokens are never used after sign-in, so they are not kept. */
          before: (account) =>
            Promise.resolve({
              data: { ...account, accessToken: null, refreshToken: null, idToken: null },
            }),
        },
        update: {
          before: (account) =>
            Promise.resolve({
              data: { ...account, accessToken: null, refreshToken: null, idToken: null },
            }),
        },
      },
    },
    hooks: {
      after: createAuthMiddleware((context) => {
        /* Who it was, once a sign-in made a session: the Person's id, never the address. */
        const signedIn = context.context.newSession
        if (signedIn) {
          const personId: unknown = signedIn.user.personId
          note({ actor: typeof personId === 'string' && personId !== '' ? personId : null })
        }
        return Promise.resolve()
      }),
    },
    plugins: [
      magicLink({
        expiresIn: linkSeconds,
        storeToken: 'hashed',
        /*
         * Asks from one connection, an hour: a field's Wi-Fi signs a whole day's
         * players in, but one script cannot spend the deployment's hourly cap
         * (`AUTH_EMAILS_PER_HOUR`) alone (C26.2). One window per route, so this
         * replaces the five a minute it had.
         */
        rateLimit: { window: 3600, max: 30 },
        async sendMagicLink({ email, token }, ctx) {
          /*
           * Whatever happens here, the answer is the same: whether the address
           * has an account, was written to a moment ago, or could not be
           * reached is not for the asker to learn.
           */
          try {
            if (emailWay() === null) {
              note({ signIn: 'failed', refusal: 'No email provider is configured' })
              return
            }
            /* Off production only listed addresses are mailed (`EMAIL_TO_ONLY`): the asker is told the same. */
            if (!mayMail(email)) {
              note({ refusal: 'notMailedHere' })
              return
            }
            const allowed = await emailAllowed(config, email)
            if (allowed !== 'ok') {
              /* Kept with the step: the asker is told nothing different. */
              note({ refusal: allowed })
              if (allowed === 'totalLimited') {
                writeLine({ level: 'warn', event: 'auth.emailCap', message: 'Email cap reached' })
              }
              return
            }
            /*
             * Where the asker was going travels with the link, kept here beside
             * it: whichever browser opens it goes back there (C27.19).
             */
            const place = travelPath(cookieValue(ctx?.headers?.get('cookie') ?? '', returnCookie))
            if (place !== undefined && ctx !== undefined) {
              await ctx.context.internalAdapter.createVerificationValue({
                identifier: linkReturnId(token),
                value: place,
                expiresAt: new Date(Date.now() + linkSeconds * 1000),
              })
            }
            await sendEmail({ to: email, ...linkEmail(`${config.url}${confirmPath}#${token}`) })
          } catch (error) {
            /* Its name and status only: a provider's own message may repeat the address. */
            const { name, message } = describeError(error)
            note({ signIn: 'failed', refusal: `${name}: ${message}` })
          }
        },
      }),
      ...(oidc.length === 0 ? [] : [genericOAuth({ config: oidc })]),
      ...agentPlugins(providerOptions({ url: config.url, resources: config.agentResources })),
    ],
  })
}

let built: { auth: ReturnType<typeof build>; config: Configured } | undefined

/** The one Better Auth instance, or `null` where sign-in is not configured. */
/**
 * The row that keeps where an emailed link returns to (C27.19), named by the
 * link's secret hashed, as the link itself is kept: the table never holds
 * anything that signs someone in.
 */
export function linkReturnId(token: string): string {
  return `sign-in-return:${createHash('sha256').update(token).digest('base64url')}`
}

export function auth(): ReturnType<typeof build> | null {
  const config = authConfig()
  if (config === null) return null
  if (built?.config.url !== config.url || built.config.secret !== config.secret) {
    built = { auth: build(config), config }
  }
  return built.auth
}
