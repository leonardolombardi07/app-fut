import { can, type GroupId } from '@repo/domain'
import { Link, Navigate } from '@tanstack/react-router'
import { ChevronRight, Trophy } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useMayFoundGroup } from '@/lib/data'
import { RowIcon, sheetCardClass, sheetRowClass } from '../../../-shared/group-switcher'
import { GroupMark } from '../../../-shared/group-mark'
import { useMyGroups, type MyGroup } from '../../../-shared/my-groups'
import { Screen, Section } from '../../../-shared/screen'
import { Block } from '../../../-shared/screen-skeleton'
import { noGroup } from './search'

/** The groups whose championships the reader creates: where they may manage them. */
export function useOrganized(): MyGroup[] {
  return useMyGroups().filter(({ role }) => can(role, 'competition.manage'))
}

/**
 * "De qual grupo?", asked only when there is more than one answer (C27.13):
 * each group the reader organizes, and none, for whoever may found a group
 * (a group is made for it). With one answer it is taken; with none, the
 * screen says why, rather than offering what would be refused.
 */
export function WhichGroup() {
  const intl = useIntl()
  const organized = useOrganized()
  const mayFound = useMayFoundGroup()
  const [only] = organized
  /* Until the gate is known, nothing is offered that may vanish. */
  if (mayFound === undefined) return <Waiting />
  if (only === undefined) {
    return mayFound ? (
      <Navigate to="/app/campeonatos/novo" search={{ grupo: noGroup }} replace />
    ) : (
      <NotOffered />
    )
  }
  if (!mayFound && organized.length === 1) {
    return <Navigate to="/app/campeonatos/novo" search={{ grupo: only.group.id }} replace />
  }
  return (
    <Screen
      title={intl.formatMessage({ id: 'competitions.create.title' })}
      back={{ to: '/app/voce' }}
      width="form"
    >
      <Section
        title={intl.formatMessage({ id: 'championship.new.whose.title' })}
        {...(mayFound ? {} : { help: intl.formatMessage({ id: 'championship.new.whose.help' }) })}
      >
        <ul className={sheetCardClass} data-testid="championship-whose">
          {organized.map(({ group, role }) => (
            <li key={group.id}>
              <WhoseRow grupo={group.id} testId={`championship-whose-${group.id}`}>
                <GroupMark group={group} zoomable={false} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{group.name}</span>
                  <span className="block truncate text-sm font-normal text-text-muted">
                    <FormattedMessage id={`member.role.${role}`} />
                  </span>
                </span>
              </WhoseRow>
            </li>
          ))}
          {mayFound ? (
            <li>
              <WhoseRow grupo={noGroup} testId="championship-whose-none">
                <RowIcon>
                  <Trophy className="size-5" />
                </RowIcon>
                <span className="min-w-0 flex-1">
                  <span className="block">
                    <FormattedMessage id="championship.new.whose.none" />
                  </span>
                  <span className="block text-sm font-normal text-text-muted">
                    <FormattedMessage id="championship.new.whose.none.hint" />
                  </span>
                </span>
              </WhoseRow>
            </li>
          ) : null}
        </ul>
      </Section>
    </Screen>
  )
}

function WhoseRow({
  grupo,
  testId,
  children,
}: {
  grupo: GroupId | typeof noGroup
  testId: string
  children: ReactNode
}) {
  return (
    <Link
      to="/app/campeonatos/novo"
      search={{ grupo }}
      data-testid={testId}
      className={sheetRowClass}
    >
      {children}
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </Link>
  )
}

/** While it is not known yet whether the reader may make a group: rows the size of the answers. */
export function Waiting() {
  const intl = useIntl()
  return (
    <Screen title={intl.formatMessage({ id: 'competitions.create.title' })} width="form">
      <div className="flex flex-col gap-2" aria-busy="true">
        <Block className="h-5 w-40" />
        <Block className="h-32" />
      </div>
    </Screen>
  )
}

/**
 * Someone who organizes no group and may not make one: championships start
 * inside a group, and new groups are by invitation for now. Says so, and
 * offers what they can do.
 */
export function NotOffered() {
  const intl = useIntl()
  return (
    <Screen
      title={intl.formatMessage({ id: 'competitions.create.title' })}
      back={{ to: '/app/voce' }}
      width="form"
    >
      <div data-testid="championship-not-offered">
        <EmptyState
          title={intl.formatMessage({ id: 'championship.new.notOffered.title' })}
          description={intl.formatMessage({ id: 'championship.new.notOffered.description' })}
          action={
            <Link to="/app/descobrir" className={buttonClass({ variant: 'secondary' })}>
              <FormattedMessage id="home.noGroup.discover" />
            </Link>
          }
        />
      </div>
    </Screen>
  )
}
