import { createHmac, randomUUID } from 'node:crypto'
import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { genericOAuth, magicLink, type GenericOAuthConfig } from 'better-auth/plugins'
import { confirmPath } from '@/lib/data/wire'
import { messageText as text } from '@/lib/messages'
import { authDatabase } from './auth-database'
import { authAccount, authRateLimit, authSession, authUser, authVerification } from './auth-schema'
import { describeError, note, writeLine } from './context'
import { emailWay, sendEmail } from './email'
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
 *   addresses are never joined.
 * - **The link in the email is ours**: it opens a page with one button
 *   (`/entrar/confirmar`), and only that button spends it. A mail scanner
 *   that fetches links therefore does not use it up. Its secret travels in
 *   the address's fragment, which no server or log ever sees, and only its
 *   hash is stored.
 * - **Addresses come from configuration** (`AUTH_URL`), never from the
 *   request's `Host`: the link in an email and the address a provider sends
 *   people back to cannot be steered by whoever makes the request.
 * - **Nothing is refreshed while answering the API.** `actorOf` reads a
 *   session without extending it, because it cannot set the cookie that
 *   would have to follow; the page asks `/api/auth/get-session` once per
 *   load, and that keeps both in step.
 */

/** How long an emailed link works, in seconds. */
export const linkSeconds = 600
/** How long a session lasts without being used, and how often its end is pushed out. */
const sessionSeconds = 60 * 60 * 24 * 60
const sessionRefreshSeconds = 60 * 60 * 24

/** At most one email a minute and five an hour to one address, whoever asks. */
const addressLimits = [
  { seconds: 60, max: 1 },
  { seconds: 3600, max: 5 },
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
}

/**
 * Where sign-in lives and what signs its cookies, or `null` when either is
 * missing: then nobody signs in and nothing here is offered. A preview
 * deployment takes its address from Vercel's own variable. Everything about
 * where this runs and whom it trusts is read here, and only here: nothing
 * assumes the web app's process or origin.
 */
export function authConfig(): Configured | null {
  const secret = env('AUTH_SECRET')
  if (secret === undefined || secret.length < 32) return null
  const preview = process.env.VERCEL_ENV === 'preview' ? env('VERCEL_URL') : undefined
  const named = env('AUTH_URL')?.replace(/\/+$/, '')
  const url = named ?? (preview === undefined ? undefined : `https://${preview}`)
  if (url === undefined) return null
  const added = (env('AUTH_TRUSTED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => /^https?:\/\/[^/]+$/.test(origin))
  return {
    url,
    secret,
    /* Where the route that hands requests to `handleAuth` is mounted; it moves with that route. */
    basePath: '/api/auth',
    trustedOrigins: [new URL(url).origin, ...added],
    cookieDomain: env('AUTH_COOKIE_DOMAIN'),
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

/** Whether one more email may go to this address now; counted either way. */
async function addressAllows(secret: string, email: string): Promise<boolean> {
  const hash = addressHash(secret, email)
  const [counts] = await database().query(
    `SELECT count(*) FILTER (WHERE at > now() - make_interval(secs => $2::integer)) AS short,
            count(*) FILTER (WHERE at > now() - make_interval(secs => $3::integer)) AS long
     FROM auth_email_sends WHERE address_hash = $1`,
    [hash, addressLimits[0].seconds, addressLimits[1].seconds],
  )
  const allowed =
    counts === undefined ||
    (whole(counts, 'short') < addressLimits[0].max && whole(counts, 'long') < addressLimits[1].max)
  if (allowed) {
    await database().query('INSERT INTO auth_email_sends (id, address_hash) VALUES ($1, $2)', [
      randomUUID(),
      hash,
    ])
    /* What no limit looks at any more goes with the same request: one indexed delete. */
    await database().query(`DELETE FROM auth_email_sends WHERE at < now() - interval '1 day'`)
  }
  return allowed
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
      },
    }),
    user: {
      additionalFields: {
        /* Set only by `account.ts`: never taken from a request. */
        playerId: { type: 'string', required: false, input: false },
      },
    },
    session: { expiresIn: sessionSeconds, updateAge: sessionRefreshSeconds },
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
        /* Who it was, once a sign-in made a session: the player id, never the address. */
        const signedIn = context.context.newSession
        if (signedIn) {
          const playerId: unknown = signedIn.user.playerId
          note({ actor: typeof playerId === 'string' ? playerId : null })
        }
        return Promise.resolve()
      }),
    },
    plugins: [
      magicLink({
        expiresIn: linkSeconds,
        storeToken: 'hashed',
        rateLimit: { window: 60, max: 5 },
        async sendMagicLink({ email, token }) {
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
            if (!(await addressAllows(config.secret, email))) {
              /* Kept with the step: the asker is told nothing different. */
              note({ refusal: 'addressLimited' })
              return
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
    ],
  })
}

let built: { auth: ReturnType<typeof build>; config: Configured } | undefined

/** The one Better Auth instance, or `null` where sign-in is not configured. */
export function auth(): ReturnType<typeof build> | null {
  const config = authConfig()
  if (config === null) return null
  if (built?.config.url !== config.url || built.config.secret !== config.secret) {
    built = { auth: build(config), config }
  }
  return built.auth
}
