import { type DiscoverFeedItem, type PlayerAvailability } from '@repo/domain'
import { useDeferredValue } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { useDiscoverFeed, type DiscoverFilter } from '@/lib/data'
import { MyPost } from './my-post'
import { PostCard } from './post-card'
import { WindowedGrid } from './windowed-grid'
import { callOfItem, labelsOfItem, type Viewer } from './world'

export type FeedFilter = {
  kind: 'peladas' | 'campeonatos' | undefined
  role: 'goleiro' | 'linha' | undefined
}

/** The chips' words in the address, as the query takes them. */
function queryFilter(filter: FeedFilter): DiscoverFilter {
  return {
    kind:
      filter.kind === undefined ? undefined : filter.kind === 'peladas' ? 'session' : 'competition',
    role:
      filter.role === undefined ? undefined : filter.role === 'goleiro' ? 'goalkeeper' : 'outfield',
  }
}

/*
 * Read page by page from the API (`discoverFeed`), in its order, and drawn
 * only near what is in view. The group's own invitations come first, since
 * they wait on the viewer.
 */
export function Feed({
  viewer,
  myPost,
  now,
  filter,
  onFilter,
  selectedId,
  onOpen,
}: {
  viewer: Viewer
  myPost: PlayerAvailability | undefined
  now: string
  filter: FeedFilter
  onFilter: (next: FeedFilter) => void
  selectedId: string | undefined
  onOpen: (callId: string) => void
}) {
  const intl = useIntl()
  /* A chip keeps the cards on screen until the narrowed first page is in, instead of a skeleton. */
  const kind = useDeferredValue(filter.kind)
  const role = useDeferredValue(filter.role)
  const feed = useDiscoverFeed(queryFilter({ kind, role }))
  const invitations = feed.pages[0]?.invitations ?? []
  const items = feed.pages.flatMap((page) => page.items)
  const kinds = [
    { value: undefined, id: 'discover.filter.all' },
    { value: 'peladas', id: 'discover.filter.sessions' },
    { value: 'campeonatos', id: 'discover.filter.competitions' },
  ] as const
  const roles = [
    { value: 'goleiro', id: 'discover.filter.goalkeeper' },
    { value: 'linha', id: 'discover.filter.outfield' },
  ] as const

  function card(item: DiscoverFeedItem) {
    const labels = labelsOfItem(item)
    if (labels === undefined) return null
    return (
      <PostCard
        call={callOfItem(item, viewer.playerId)}
        labels={labels}
        left={item.call.left}
        viewer={viewer}
        now={now}
        selected={item.call.id === selectedId}
        onOpen={() => {
          onOpen(item.call.id)
        }}
      />
    )
  }

  return (
    <div className="@container flex flex-col gap-4 md:gap-6">
      {invitations.length === 0 ? null : (
        <section className="flex flex-col gap-2" data-testid="invitations">
          <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="discover.invitations" values={{ count: invitations.length }} />
          </h2>
          <ul className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @6xl:grid-cols-3">
            {invitations.map((item) => (
              <li key={item.call.id}>{card(item)}</li>
            ))}
          </ul>
        </section>
      )}

      {viewer.card === undefined ? null : <MyPost post={myPost} />}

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

      {items.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'discover.empty.title' })}
          description={intl.formatMessage({ id: 'discover.empty.description' })}
        />
      ) : (
        <div className="flex flex-col">
          <WindowedGrid
            items={items}
            keyOf={(item) => item.call.id}
            render={card}
            total={feed.hasMore ? undefined : items.length}
            onNearEnd={() => {
              if (feed.hasMore && !feed.loading && !feed.failed) feed.more()
            }}
            testId="feed"
          />
          {feed.failed ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-2 py-2 text-sm sm:flex-row sm:justify-center"
              data-testid="feed-more-failed"
            >
              <p>
                <FormattedMessage id="discover.more.failed" />
              </p>
              <Button
                variant="secondary"
                size="sm"
                data-testid="feed-more-retry"
                onClick={feed.more}
              >
                <FormattedMessage id="discover.more.retry" />
              </Button>
            </div>
          ) : feed.loading ? (
            <p role="status" className="py-2 text-center text-sm text-text-muted">
              <FormattedMessage id="discover.more.loading" />
            </p>
          ) : null}
        </div>
      )}

      <p className="text-center text-xs text-text-muted">
        <FormattedMessage id="discover.minors" />
      </p>
    </div>
  )
}
