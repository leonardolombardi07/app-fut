import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps } from '@tanstack/react-router'
import {
  ChevronRight,
  Compass,
  Hand,
  LayoutGrid,
  PlusCircle,
  SlidersHorizontal,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Section } from '../../-shared/screen'

type Entry = {
  icon: LucideIcon
  title: MessageKey
  hint: MessageKey
  testId: string
  link: Pick<LinkProps, 'to'>
}

/**
 * What is the person's and no group's: finding somewhere to play, their
 * profile, the app's settings, a goalkeeper's work, starting a group. On a
 * phone this is the only way to most of them, so each says what is there.
 */
export function Beyond({
  keeper,
  grouped,
}: {
  keeper: boolean
  /** Whether the person is in a group already. */
  grouped: boolean
}) {
  const intl = useIntl()
  const entries: Entry[] = [
    {
      icon: Compass,
      title: 'you.discover',
      hint: 'you.discover.hint',
      testId: 'you-discover',
      link: { to: '/app/descobrir' },
    },
    ...(keeper
      ? [
          {
            icon: Hand,
            title: 'you.goalkeeper',
            hint: 'you.goalkeeper.hint',
            testId: 'you-goalkeeper',
            link: { to: '/app/goleiro' },
          } satisfies Entry,
        ]
      : []),
    {
      icon: UserRound,
      title: 'you.profile',
      hint: 'you.profile.hint',
      testId: 'you-profile',
      link: { to: '/app/perfil' },
    },
    {
      icon: SlidersHorizontal,
      title: 'you.config',
      hint: 'you.config.hint',
      testId: 'you-config',
      link: { to: '/app/configuracoes' },
    },
    /* "Another" group only for someone who has one: with none, the screen leads with starting the first. */
    ...(grouped
      ? [
          {
            icon: PlusCircle,
            title: 'you.newGroup',
            hint: 'you.newGroup.hint',
            testId: 'you-new-group',
            link: { to: '/app/grupo/novo' },
          } satisfies Entry,
        ]
      : []),
    {
      icon: LayoutGrid,
      title: 'you.dev',
      hint: 'you.dev.hint',
      testId: 'you-dev',
      link: { to: '/dev' },
    },
  ]
  return (
    <Section title={intl.formatMessage({ id: 'you.beyond.title' })}>
      <ul className="divide-y divide-border rounded-2xl border border-border">
        {entries.map((entry) => (
          <li key={entry.title}>
            <Link
              {...entry.link}
              data-testid={entry.testId}
              className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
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
    </Section>
  )
}
