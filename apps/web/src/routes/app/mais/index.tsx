import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps, createFileRoute } from '@tanstack/react-router'
import {
  ChartColumn,
  ChevronRight,
  Compass,
  Hand,
  LayoutGrid,
  PlusCircle,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useHomeGroupId, usePlayer, useViewer } from '@/lib/data'
import { Screen } from '../-shared/screen'

export const Route = createFileRoute('/app/mais/')({
  component: MoreScreen,
})

type Entry = {
  icon: LucideIcon
  title: MessageKey
  hint: MessageKey
  testId: string
  link: Pick<LinkProps, 'to' | 'params'>
}

function MoreScreen() {
  const intl = useIntl()
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  const player = usePlayer(viewer.playerId)

  const entries: Entry[] = [
    ...(groupId === undefined
      ? []
      : [
          {
            icon: Trophy,
            title: 'more.competitions',
            hint: 'more.competitions.hint',
            testId: 'more-competitions',
            link: { to: '/app/grupo/$groupId/campeonatos', params: { groupId } },
          } satisfies Entry,
          {
            icon: ChartColumn,
            title: 'more.stats',
            hint: 'more.stats.hint',
            testId: 'more-stats',
            link: { to: '/app/grupo/$groupId/estatisticas', params: { groupId } },
          } satisfies Entry,
        ]),
    {
      icon: Compass,
      title: 'more.discover',
      hint: 'more.discover.hint',
      testId: 'more-discover',
      link: { to: '/app/descobrir' },
    },
    {
      icon: UserRound,
      title: 'more.profile',
      hint: 'more.profile.hint',
      testId: 'more-profile',
      link: { to: '/app/perfil' },
    },
    {
      icon: SlidersHorizontal,
      title: 'more.config',
      hint: 'more.config.hint',
      testId: 'more-config',
      link: { to: '/app/configuracoes' },
    },
    ...(groupId !== undefined
      ? [
          {
            icon: ShieldCheck,
            title: 'more.admin',
            hint: 'more.admin.hint',
            testId: 'more-admin',
            link: { to: '/app/grupo/$groupId/admin', params: { groupId } },
          } satisfies Entry,
        ]
      : []),
    ...(player?.position === 'goalkeeper'
      ? [
          {
            icon: Hand,
            title: 'more.goalkeeper',
            hint: 'more.goalkeeper.hint',
            testId: 'more-goalkeeper',
            link: { to: '/app/goleiro' },
          } satisfies Entry,
        ]
      : []),
    ...(groupId === undefined
      ? []
      : [
          {
            icon: Settings,
            title: 'more.settings',
            hint: 'more.settings.hint',
            testId: 'more-settings',
            link: { to: '/app/grupo/$groupId/ajustes', params: { groupId } },
          } satisfies Entry,
        ]),
    {
      icon: PlusCircle,
      title: 'more.newGroup',
      hint: 'more.newGroup.hint',
      testId: 'more-new-group',
      link: { to: '/app/grupo/novo' },
    },
    {
      icon: LayoutGrid,
      title: 'more.dev',
      hint: 'more.dev.hint',
      testId: 'more-dev',
      link: { to: '/dev' },
    },
  ]

  return (
    <Screen title={intl.formatMessage({ id: 'more.title' })}>
      <ul className="*:border-b *:border-border md:grid md:grid-cols-2 md:gap-4 md:*:rounded-2xl md:*:border md:*:px-4 xl:grid-cols-3">
        {entries.map((entry) => (
          <li key={entry.title}>
            <Link
              {...entry.link}
              data-testid={entry.testId}
              className="flex min-h-16 items-center gap-4 py-3"
            >
              <entry.icon aria-hidden="true" className="size-6 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  <FormattedMessage id={entry.title} />
                </span>
                <span className="block text-sm text-text-muted">
                  <FormattedMessage id={entry.hint} />
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  )
}
