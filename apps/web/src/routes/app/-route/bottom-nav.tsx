import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps } from '@tanstack/react-router'
import { Home, Menu, Trophy, Users, Wallet, type LucideIcon } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'

type Item = {
  label: MessageKey
  icon: LucideIcon
  testId: string
  link: Pick<LinkProps, 'to' | 'params'>
  /** Match only the exact path, for the home tab. */
  exact?: boolean
}

function itemsFor(groupId: GroupId | undefined): Item[] {
  const home: Item = {
    label: 'nav.home',
    icon: Home,
    testId: 'nav-home',
    link: { to: '/app' },
    exact: true,
  }
  const more: Item = {
    label: 'nav.more',
    icon: Menu,
    testId: 'nav-more',
    link: { to: '/app/mais' },
  }
  if (groupId === undefined) return [home, more]
  const params = { groupId }
  return [
    home,
    {
      label: 'nav.roster',
      icon: Users,
      testId: 'nav-roster',
      link: { to: '/app/grupo/$groupId/elenco', params },
    },
    {
      label: 'nav.ledger',
      icon: Wallet,
      testId: 'nav-ledger',
      link: { to: '/app/grupo/$groupId/caixa', params },
    },
    {
      label: 'nav.ranking',
      icon: Trophy,
      testId: 'nav-ranking',
      link: { to: '/app/grupo/$groupId/ranking', params },
    },
    more,
  ]
}

/**
 * Navigation between the top-level areas of the current group: a thumb-zone bar
 * at the bottom on phones, a side rail from tablet width up.
 */
export function BottomNav({ groupId }: { groupId: GroupId | undefined }) {
  const intl = useIntl()
  return (
    <nav
      aria-label={intl.formatMessage({ id: 'nav.label' })}
      className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-md border-t border-border bg-surface px-2 pt-1 md:sticky md:inset-auto md:top-0 md:order-first md:mx-0 md:h-dvh md:w-48 md:shrink-0 md:flex-col md:gap-1 md:border-t-0 md:border-r md:px-3 md:pt-6"
    >
      {itemsFor(groupId).map((item) => (
        <Link
          key={item.label}
          {...item.link}
          activeOptions={{ exact: item.exact ?? false }}
          activeProps={{ className: 'text-text' }}
          inactiveProps={{ className: 'text-text-muted' }}
          data-testid={item.testId}
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold md:min-h-12 md:flex-none md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base md:hover:bg-surface-muted"
        >
          <item.icon aria-hidden="true" className="size-6" />
          <FormattedMessage id={item.label} />
        </Link>
      ))}
    </nav>
  )
}
