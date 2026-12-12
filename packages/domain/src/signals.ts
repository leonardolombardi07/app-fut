import { z } from 'zod'
import { resourceNames } from './contract'
import { competitionAt, type Visible } from './public-view'
import {
  competitionOfPublicHead,
  groupOfCupsHead,
  personOfCallsHead,
  subjectOf,
  type SubjectLookup,
} from './subjects'

/*
 * Signals (docs/design/data-loading.md section 7; docs/architecture.md
 * section 9): "this subject is now at this version", published after a
 * write commits, through a vendor behind the API's `signals` port. Nothing
 * else travels: no rows, no resource names. A device that holds the subject
 * at a lower version asks the subjects endpoint "since"; one that does not
 * hold it does nothing. Pure: the API and the mock place signals alike.
 */

/**
 * What a signal may name: a subject, or a head that is a version alone
 * (`cups:<group>`, `public:<championship>`), which a named answer's `ETag`
 * reads though nothing holds it.
 */
export const SignalSubject = z
  .string()
  .max(200)
  .regex(/^(core|day|cup|history|me|cups|public|calls):[^\s]+$/, 'A signal names kind:id')
export type SignalSubject = z.infer<typeof SignalSubject>

/**
 * What a client from before the `public:` and `calls:` heads parses: its
 * feed is cut to these (`feedVersionParam`), or one unknown key would fail
 * the whole answer.
 */
const firstSignalKinds = /^(core|day|cup|history|me|cups):/

/** Whether a client of this feed version parses a moved key. */
export function knownToFeed(subject: string, version: number): boolean {
  return version >= 2 || firstSignalKinds.test(subject)
}

/** One subject's new version, and the page that wrote it (`x-client-id`), so a page ignores its own writes. */
export const Signal = z.object({
  subject: SignalSubject,
  version: z.number().int().nonnegative(),
  origin: z.string().max(200).nullable(),
})
export type Signal = z.infer<typeof Signal>

/**
 * Where a signal is heard. One channel per group (its core, history, days
 * and championships) and one per person (what is about them). A day has a
 * channel of its own too, for whoever reads that day without its group (a
 * player hired from outside, `Reader.days`): they may not hear the group's.
 * A published championship has a public one (E1), which anyone on its page
 * may hear, signed out included: it carries its `public:` head and nothing
 * else.
 */
export const SignalChannel = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('group'), id: z.string().min(1) }),
  z.object({ kind: z.literal('person'), id: z.string().min(1) }),
  z.object({ kind: z.literal('day'), id: z.string().min(1) }),
  z.object({ kind: z.literal('public'), id: z.string().min(1) }),
])
export type SignalChannel = z.infer<typeof SignalChannel>

export function channelTag(channel: SignalChannel): string {
  return `${channel.kind}:${channel.id}`
}

/**
 * The channels a subject's signal goes to. The directory has none: the
 * Descobrir list refreshes on focus and on a timer. A championship that no
 * group hosts has no subject channel: what its page shows is told on its
 * public channel, the rest through the poll.
 */
export function channelsOfSubject(
  subject: string,
  lookup: Pick<SubjectLookup, 'get'>,
): SignalChannel[] {
  const head = groupOfCupsHead(subject)
  if (head !== undefined) return [{ kind: 'group', id: head }]
  const shown = competitionOfPublicHead(subject)
  if (shown !== undefined) return [{ kind: 'public', id: shown }]
  const called = personOfCallsHead(subject)
  if (called !== undefined) return [{ kind: 'person', id: called }]
  const parsed = subjectOf(subject)
  if (parsed === undefined) return []
  switch (parsed.kind) {
    case 'core':
    case 'history':
      return [{ kind: 'group', id: parsed.id }]
    case 'me':
      return [{ kind: 'person', id: parsed.id }]
    case 'day': {
      const session = lookup.get('sessions', parsed.id)
      const day: SignalChannel = { kind: 'day', id: parsed.id }
      return session === undefined ? [day] : [{ kind: 'group', id: session.groupId }, day]
    }
    case 'cup': {
      const groupId = lookup.get('competitions', parsed.id)?.groupId
      return groupId === undefined ? [] : [{ kind: 'group', id: groupId }]
    }
  }
}

/**
 * The channels a reader hears: their groups', their own, and the days they
 * were hired for. The token names exactly these, and the poll cuts by them.
 */
export function readerChannels(reader: {
  actor: string
  groups: Iterable<string>
  days: Iterable<string>
}): SignalChannel[] {
  return [
    ...[...reader.groups].sort().map((id): SignalChannel => ({ kind: 'group', id })),
    { kind: 'person', id: reader.actor },
    ...[...reader.days].sort().map((id): SignalChannel => ({ kind: 'day', id })),
  ]
}

/**
 * The public channel of the championship a page is on, by its id or an
 * address it has or had; none while it is not published. An unknown address
 * and an unpublished championship answer alike.
 */
export function publicChannelAt(visible: Visible, address: string): SignalChannel | undefined {
  const competition = competitionAt(visible, address)
  return competition === undefined ? undefined : { kind: 'public', id: competition.id }
}

/** A subject's version, as the poll tells it: what a signal would have carried, without its origin. */
export const Moved = z.object({
  subject: SignalSubject,
  version: z.number().int().nonnegative(),
})
export type Moved = z.infer<typeof Moved>

/**
 * What moved that this reader hears (section 7): each subject whose channels
 * meet theirs, as a signal on those channels would have reached them.
 */
export function heardBy(
  moved: readonly Moved[],
  channels: readonly SignalChannel[],
  lookup: Pick<SubjectLookup, 'get'>,
): Moved[] {
  const mine = new Set(channels.map(channelTag))
  return moved.filter((one) =>
    channelsOfSubject(one.subject, lookup).some((channel) => mine.has(channelTag(channel))),
  )
}

/**
 * `GET /api/v1/changes?since=`: the store's head and timeline; the resources
 * that changed after `since` (today's client, until the switch); and the
 * subjects that moved, with their versions, cut for the reader. A visitor
 * hears no subject. `everything`: the store cannot say what moved since that
 * cursor (it was replaced, or too much moved), so anything held may have.
 * Neither (an API from before subjects): nothing is told by subject.
 */
export const ChangeFeed = z.object({
  seq: z.number().int(),
  epoch: z.string().optional(),
  changed: z.array(z.enum(resourceNames)),
  moved: z.array(Moved).optional(),
  everything: z.literal(true).optional(),
})
export type ChangeFeed = z.infer<typeof ChangeFeed>

/**
 * How a page listens (`GET /api/v1/signals`): the vendor's address, a
 * short-lived token the API signed that lets it subscribe to exactly these
 * channels and publish to none, each channel's name at the vendor, and when
 * to ask again (before `expiresAt`, and after the person's own subject
 * moves: a membership may have changed). `none`: no vendor here; the poll
 * (`/api/v1/changes`) is all there is.
 */
export const SignalsConnection = z.discriminatedUnion('vendor', [
  z.object({
    vendor: z.literal('appsync'),
    /** The real-time endpoint (`wss://.../event/realtime`). */
    url: z.string(),
    /** The HTTP host the token is presented for (AppSync's `host` header). */
    host: z.string(),
    token: z.string(),
    expiresAt: z.iso.datetime(),
    channels: z.array(z.object({ channel: SignalChannel, name: z.string() })),
  }),
  z.object({
    vendor: z.literal('fake'),
    token: z.string(),
    expiresAt: z.iso.datetime(),
    channels: z.array(z.object({ channel: SignalChannel, name: z.string() })),
  }),
  z.object({ vendor: z.literal('none') }),
])
export type SignalsConnection = z.infer<typeof SignalsConnection>
