import { displayName, lineOf } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Plus, Trophy } from 'lucide-react'
import { Suspense } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Tooltip } from '@/components/ui/tooltip'
import { useAccountFacts, useOwnSubjects, usePlayer, useViewer } from '@/lib/data'
import { BrandFooter } from '../-shared/brand'
import { CodeCard } from '../-shared/code-card'
import { GroupList, useCreateOffers } from '../-shared/group-switcher'
import { KeeperCard } from '../-shared/keeper-card'
import { useMyGroups } from '../-shared/my-groups'
import { Screen, Section } from '../-shared/screen'
import { Beyond } from './-index/beyond'
import { Invitations } from './-index/invitations'
import { UnlinkNotices } from './-index/unlink-notices'
import { Numbers } from './-index/numbers'
import { Reviews } from './-index/reviews'
import { Week } from './-index/week'
import { PlayerAvatar } from '../-shared/player-avatar'
import { Block } from '../-shared/screen-skeleton'
import { DeviceButton } from '../-shared/queue/kept-day'
import { UserSwitcher } from '../-shared/user-switcher'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/voce/')({
  head: () => pageHead({ title: 'meta.you.title' }),
  component: YouScreen,
})

/* Under the list on a phone, each a whole target by the thumb. */
const phoneCreateClass =
  'flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action md:hidden'

/* Title and the card of four figures. */
const numbersSkeleton = <Block className="h-44" />

/** Its header is led by them, never by a group. It is also where someone in no group lands. */
function YouScreen() {
  const intl = useIntl()
  const viewer = useViewer()
  const player = usePlayer(viewer.playerId, useOwnSubjects())
  const account = useAccountFacts(viewer.playerId, useOwnSubjects())
  const mine = useMyGroups()
  const offers = useCreateOffers(mine)
  const keeper = player !== undefined && lineOf(player.position) === 'goalkeeper'
  const [firstGroup, ...otherGroups] = mine.map((entry) => entry.group.id)

  return (
    <Screen
      title={intl.formatMessage({ id: 'you.title' })}
      kicker={player ? displayName(player) : undefined}
      mark={
        player ? (
          /* The link's target stretches over the name and title beside the face. */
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
      /* The rail has it beside Voce from tablets up; phones have no rail. */
      actions={
        <>
          <DeviceButton />
          <UserSwitcher look="button" className="md:hidden" />
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          {/* A group asking them in comes before everything: it waits on their answer. */}
          <Invitations accountId={viewer.accountId} />
          <UnlinkNotices accountId={viewer.accountId} />
          {mine.length === 0 ? (
            <EmptyState
              title={intl.formatMessage({ id: 'home.noGroup.title' })}
              /* Making a group is by invitation for now: who may not is not offered it (C27.13). */
              description={intl.formatMessage({
                id: offers.newGroup
                  ? 'home.noGroup.description'
                  : 'home.noGroup.description.joinOnly',
              })}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {offers.newGroup ? (
                    <Link
                      to="/app/grupo/novo"
                      className={buttonClass()}
                      data-testid="you-create-group"
                    >
                      <FormattedMessage id="home.noGroup.action" />
                    </Link>
                  ) : null}
                  {offers.newChampionship ? (
                    <Link
                      to="/app/campeonatos/novo"
                      className={buttonClass({ variant: 'secondary' })}
                      data-testid="you-create-championship"
                    >
                      <FormattedMessage id="home.noGroup.championship" />
                    </Link>
                  ) : null}
                  <Link to="/app/descobrir" className={buttonClass({ variant: 'secondary' })}>
                    <FormattedMessage id="home.noGroup.discover" />
                  </Link>
                </div>
              }
            />
          ) : null}
          {/* In no group, the way into one is an organizer's invitation: their code is what to hand over. */}
          {mine.length === 0 && player !== undefined ? (
            <CodeCard player={player} claimed={account.claimed} />
          ) : null}
          {/* Someone in no group may still be on a pelada's list, as a guest or a hired keeper. */}
          <Week viewerId={viewer.playerId} quiet={mine.length === 0} />
          {mine.length === 0 ? null : (
            <Section
              title={intl.formatMessage({ id: 'groups.title' })}
              /* In the heading from tablets up; a phone has them under the list, by the thumb. */
              action={
                offers.newChampionship || offers.newGroup ? (
                  <div className="flex gap-1 max-md:hidden">
                    {offers.newChampionship ? (
                      <Link
                        to="/app/campeonatos/novo"
                        data-testid="you-new-championship"
                        className={buttonClass({ variant: 'ghost', size: 'sm' })}
                      >
                        <Trophy aria-hidden="true" className="size-4" />
                        <FormattedMessage id="you.newChampionship" />
                      </Link>
                    ) : null}
                    {offers.newGroup ? (
                      <Link
                        to="/app/grupo/novo"
                        data-testid="you-new-group"
                        className={buttonClass({ variant: 'ghost', size: 'sm' })}
                      >
                        <Plus aria-hidden="true" className="size-4" />
                        <FormattedMessage id="you.newGroup" />
                      </Link>
                    ) : null}
                  </div>
                ) : undefined
              }
            >
              <GroupList columns />
              {offers.newChampionship ? (
                <Link
                  to="/app/campeonatos/novo"
                  data-testid="you-new-championship-phone"
                  className={phoneCreateClass}
                >
                  <Trophy aria-hidden="true" className="size-4" />
                  <FormattedMessage id="you.newChampionship" />
                </Link>
              ) : null}
              {offers.newGroup ? (
                <Link
                  to="/app/grupo/novo"
                  data-testid="you-new-group-phone"
                  className={phoneCreateClass}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  <FormattedMessage id="you.newGroup" />
                </Link>
              ) : null}
            </Section>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {keeper ? <KeeperCard playerId={viewer.playerId} /> : null}
          {/* The server's answer: the rest of the screen does not wait for it. */}
          <Suspense fallback={numbersSkeleton}>
            <Numbers viewerId={viewer.playerId} quiet={mine.length === 0} />
          </Suspense>
          {firstGroup === undefined ? null : <Reviews groupIds={[firstGroup, ...otherGroups]} />}
          <Beyond keeper={keeper} />
        </div>
      </div>
      {/* Phones have no rail, so the brand signs off the person's own screen. */}
      <BrandFooter />
    </Screen>
  )
}
