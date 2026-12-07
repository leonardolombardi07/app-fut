import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps } from '@tanstack/react-router'
import { ChevronRight, Hand, LayoutGrid, UserRound, type LucideIcon } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { prototypeEnabled } from '@/lib/data'
import { Section } from '../../-shared/screen'

type Entry = {
  icon: LucideIcon
  title: MessageKey
  hint: MessageKey
  testId: string
  link: Pick<LinkProps, 'to'>
}

/**
 * The rest that is the person's and no group's: a goalkeeper's work and
 * their profile, each saying what is there. Finding somewhere to play and
 * starting another group sit higher up, with the week and the groups.
 */
export function Beyond({ keeper }: { keeper: boolean }) {
  const intl = useIntl()
  const entries: Entry[] = [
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
    /* The screen index switches personas and resets mock data: the prototype's alone. */
    ...(prototypeEnabled
      ? [
          {
            icon: LayoutGrid,
            title: 'you.dev',
            hint: 'you.dev.hint',
            testId: 'you-dev',
            link: { to: '/dev' },
          } satisfies Entry,
        ]
      : []),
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
