import { type OpenCall, type PlayerAvailability } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { MyPost } from './my-post'
import { PostCard } from './post-card'
import { type Subject, type Viewer } from './world'

export type FeedFilter = {
  kind: 'peladas' | 'campeonatos' | undefined
  role: 'goleiro' | 'linha' | undefined
}

export type FeedItem = { call: OpenCall; subject: Subject }

/** Whether a call passes the chips the viewer turned on. */
export function passes(call: OpenCall, filter: FeedFilter): boolean {
  if (filter.kind === 'peladas' && call.kind !== 'session') return false
  if (filter.kind === 'campeonatos' && call.kind === 'session') return false
  if (filter.role === undefined) return true
  if (call.kind === 'competitionEntry') return false
  return call.role === (filter.role === 'goleiro' ? 'goalkeeper' : 'outfield')
}

/*
 * Vagas: what other groups need, newest first, read like a feed. The group's
 * own invitations come first, since they wait on the viewer.
 */
export function Feed({
  items,
  invitations,
  viewer,
  myPost,
  now,
  filter,
  onFilter,
  selectedId,
  onOpen,
}: {
  items: readonly FeedItem[]
  invitations: readonly FeedItem[]
  viewer: Viewer
  myPost: PlayerAvailability | undefined
  now: string
  filter: FeedFilter
  onFilter: (next: FeedFilter) => void
  selectedId: string | undefined
  onOpen: (callId: string) => void
}) {
  const intl = useIntl()
  const shown = items.filter((item) => passes(item.call, filter))
  const kinds = [
    { value: undefined, id: 'discover.filter.all' },
    { value: 'peladas', id: 'discover.filter.sessions' },
    { value: 'campeonatos', id: 'discover.filter.competitions' },
  ] as const
  const roles = [
    { value: 'goleiro', id: 'discover.filter.goalkeeper' },
    { value: 'linha', id: 'discover.filter.outfield' },
  ] as const

  return (
    <div className="@container flex flex-col gap-4 md:gap-6">
      {invitations.length === 0 ? null : (
        <section className="flex flex-col gap-2" data-testid="invitations">
          <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="discover.invitations" values={{ count: invitations.length }} />
          </h2>
          <ul className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @6xl:grid-cols-3">
            {invitations.map((item) => (
              <li key={item.call.id}>
                <PostCard
                  call={item.call}
                  subject={item.subject}
                  viewer={viewer}
                  now={now}
                  selected={item.call.id === selectedId}
                  onOpen={() => {
                    onOpen(item.call.id)
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {viewer.card === undefined ? null : <MyPost post={myPost} />}

      {/* Sideways on a phone, so every chip stays one tap away without wrapping. */}
      <div
        role="toolbar"
        aria-label={intl.formatMessage({ id: 'discover.filter' })}
        className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
      >
        {kinds.map((option) => (
          <Chip
            key={option.id}
            active={filter.kind === option.value}
            data-testid={`filter-${option.value ?? 'all'}`}
            onClick={() => {
              onFilter({ ...filter, kind: option.value })
            }}
          >
            <FormattedMessage id={option.id} />
          </Chip>
        ))}
        <span aria-hidden="true" className="mx-1 w-px shrink-0 self-stretch bg-border" />
        {roles.map((option) => (
          <Chip
            key={option.id}
            active={filter.role === option.value}
            data-testid={`filter-${option.value}`}
            onClick={() => {
              onFilter({ ...filter, role: filter.role === option.value ? undefined : option.value })
            }}
          >
            <FormattedMessage id={option.id} />
          </Chip>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'discover.empty.title' })}
          description={intl.formatMessage({ id: 'discover.empty.description' })}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @6xl:grid-cols-3" data-testid="feed">
          {shown.map((item) => (
            <li key={item.call.id}>
              <PostCard
                call={item.call}
                subject={item.subject}
                viewer={viewer}
                now={now}
                selected={item.call.id === selectedId}
                onOpen={() => {
                  onOpen(item.call.id)
                }}
              />
            </li>
          ))}
        </ul>
      )}

      <p className="text-center text-xs text-text-muted">
        <FormattedMessage id="discover.minors" />
      </p>
    </div>
  )
}
