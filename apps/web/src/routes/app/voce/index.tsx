import { displayName, lineOf } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { usePlayer, useViewer } from '@/lib/data'
import { BrandFooter } from '../-shared/brand'
import { GroupList } from '../-shared/group-switcher'
import { KeeperCard } from '../-shared/keeper-card'
import { useMyGroups } from '../-shared/my-groups'
import { Screen, Section } from '../-shared/screen'
import { Beyond } from './-index/beyond'
import { Invitations } from './-index/invitations'
import { Numbers } from './-index/numbers'
import { Reviews } from './-index/reviews'
import { Week } from './-index/week'
import { PlayerAvatar } from '../-shared/player-avatar'
import { UserSwitcher } from '../-shared/user-switcher'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/voce/')({
  head: () => pageHead({ title: 'meta.you.title' }),
  component: YouScreen,
})

/**
 * The person's own place, beside the group's: everything that is theirs
 * whatever the group. Their week across groups with the answer right there,
 * the groups they are in, a goalkeeper's work, and the rest that is theirs.
 * Its header is plain and led by them, never by a group, and leads to their
 * profile. Finding somewhere to play sits with the week and starting a group
 * with the groups, each where it is wanted. It is also where someone in no
 * group lands.
 */
function YouScreen() {
  const intl = useIntl()
  const viewer = useViewer()
  const player = usePlayer(viewer.playerId)
  const mine = useMyGroups(viewer.playerId)
  const keeper = player !== undefined && lineOf(player.position) === 'goalkeeper'
  const [firstGroup, ...otherGroups] = mine.map((entry) => entry.group.id)

  return (
    <Screen
      title={intl.formatMessage({ id: 'you.title' })}
      kicker={player ? displayName(player) : undefined}
      mark={
        player ? (
          /*
           * Their face leads to their profile, and so does the whole identity
           * beside it: the link's target stretches over the name and title.
           */
          <Tooltip label={intl.formatMessage({ id: 'you.profile' })} side="bottom">
            <Link
              to="/app/perfil"
              data-testid="you-identity"
              className="shrink-0 rounded-full after:absolute after:-inset-1 after:rounded-xl focus-visible:outline-2 focus-visible:outline-action hover:opacity-90"
            >
              <PlayerAvatar player={player} zoomable={false} />
              <span className="sr-only">
                <FormattedMessage id="you.profile" />
              </span>
            </Link>
          </Tooltip>
        ) : (
          <Avatar initials="" />
        )
      }
      /* The rail has it beside Você from tablets up; phones have no rail. */
      actions={<UserSwitcher look="button" className="md:hidden" />}
    >
      {/* On a phone one column in priority order; from desktop, the rest sits beside the week. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          {/* A group asking them in comes before everything: it waits on their answer. */}
          <Invitations viewerId={viewer.playerId} />
          {mine.length === 0 ? (
            <EmptyState
              title={intl.formatMessage({ id: 'home.noGroup.title' })}
              description={intl.formatMessage({ id: 'home.noGroup.description' })}
              action={
                /* Starting a group, or finding one to play in: the two ways into the app. */
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to="/app/grupo/novo" className={buttonClass()}>
                    <FormattedMessage id="home.noGroup.action" />
                  </Link>
                  <Link to="/app/descobrir" className={buttonClass({ variant: 'secondary' })}>
                    <FormattedMessage id="home.noGroup.discover" />
                  </Link>
                </div>
              }
            />
          ) : null}
          {/* Someone in no group may still be on a pelada's list, as a guest or a hired keeper. */}
          <Week viewerId={viewer.playerId} quiet={mine.length === 0} />
          {mine.length === 0 ? null : (
            <Section
              title={intl.formatMessage({ id: 'groups.title' })}
              /* Inline in the heading from tablets up; a phone has it under the list, in reach of the thumb. */
              action={
                <Link
                  to="/app/grupo/novo"
                  data-testid="you-new-group"
                  className={cn(buttonClass({ variant: 'ghost', size: 'sm' }), 'max-md:hidden')}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  <FormattedMessage id="you.newGroup" />
                </Link>
              }
            >
              <GroupList viewerId={viewer.playerId} columns />
              <Link
                to="/app/grupo/novo"
                data-testid="you-new-group-phone"
                className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action md:hidden"
              >
                <Plus aria-hidden="true" className="size-4" />
                <FormattedMessage id="you.newGroup" />
              </Link>
            </Section>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {keeper ? <KeeperCard playerId={viewer.playerId} /> : null}
          <Numbers viewerId={viewer.playerId} quiet={mine.length === 0} />
          {firstGroup === undefined ? null : <Reviews groupIds={[firstGroup, ...otherGroups]} />}
          <Beyond keeper={keeper} />
        </div>
      </div>
      {/* Phones have no rail, so the brand signs off the person's own screen. */}
      <BrandFooter />
    </Screen>
  )
}
