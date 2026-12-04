import { ledgerAccess, type Group, type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps } from '@tanstack/react-router'
import { CalendarPlus, Link2, Receipt, Trophy, UserPlus, Zap, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem, MenuLink } from '@/components/ui/menu'
import { lazySheet } from '@/components/ui/sheet'
import { useGroup, useStanding, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'

/*
 * What an organizer starts most, from anywhere in the group: the header of
 * every hub offers it as a menu, and the group's home as a row of buttons.
 * Each drawer is loaded as its entry is neared, never with the screen; an
 * entry that has a screen of its own (an expense, an invite) goes there.
 */
const sheets = {
  session: lazySheet(() => import('../schedule-sheet').then((module) => module.ScheduleSheet)),
  person: lazySheet(() => import('../add-person-sheet').then((module) => module.AddPersonSheet)),
  championship: lazySheet(() =>
    import('./championship-sheet').then((module) => module.QuickChampionshipSheet),
  ),
}

export type QuickSheet = keyof typeof sheets

type QuickAction = {
  id: QuickSheet | 'expense' | 'invite'
  label: MessageKey
  icon: LucideIcon
} & (
  | { kind: 'sheet'; sheet: QuickSheet }
  | { kind: 'link'; link: Pick<LinkProps, 'to' | 'params' | 'search'> }
)

export type QuickActions = {
  /** What the viewer may start, in the order they are offered; empty for players. */
  actions: readonly QuickAction[]
  /** Opens one of the drawers, as an entry or another control (an empty state) asks. */
  open: (sheet: QuickSheet) => void
  /** Fetches a drawer's code ahead of the press. */
  intent: (sheet: QuickSheet) => (typeof sheets)[QuickSheet]['intent']
  /** The drawers themselves: render once, anywhere in the screen. */
  sheets: ReactNode
}

/**
 * The quick actions the viewer may take in a group, each gated by the same
 * permission its screen checks. Reads only the viewer's standing: whatever a
 * drawer needs is read by the drawer once it opens.
 */
export function useQuickActions(group: Group): QuickActions {
  const viewer = useViewer()
  const { can, standing } = useStanding(group.id, viewer.playerId)
  const [opened, setOpened] = useState<QuickSheet>()
  const params = { groupId: group.id }
  const access = ledgerAccess(standing, group.ledger)
  const actions: QuickAction[] = [
    ...(can('session.manage')
      ? [
          {
            id: 'session',
            label: 'quick.session',
            icon: CalendarPlus,
            kind: 'sheet',
            sheet: 'session',
          } satisfies QuickAction,
        ]
      : []),
    ...(can('roster.edit')
      ? [
          {
            id: 'person',
            label: 'quick.person',
            icon: UserPlus,
            kind: 'sheet',
            sheet: 'person',
          } satisfies QuickAction,
        ]
      : []),
    ...(can('competition.manage')
      ? [
          {
            id: 'championship',
            label: 'quick.championship',
            icon: Trophy,
            kind: 'sheet',
            sheet: 'championship',
          } satisfies QuickAction,
        ]
      : []),
    /* The caixa's own drawer, opened by its address: it needs the caixa's whole picture. */
    ...(access.manage
      ? [
          {
            id: 'expense',
            label: 'quick.expense',
            icon: Receipt,
            kind: 'link',
            link: { to: '/app/grupo/$groupId/caixa', params, search: { acao: 'despesa' } },
          } satisfies QuickAction,
        ]
      : []),
    /* A link others will use: made where its uses and expiry are seen, not from a menu. */
    ...(can('session.manage')
      ? [
          {
            id: 'invite',
            label: 'quick.invite',
            icon: Link2,
            kind: 'link',
            link: { to: '/app/grupo/$groupId/sobre', params, search: { aba: 'ajustes' } },
          } satisfies QuickAction,
        ]
      : []),
  ]
  function onOpenChange(sheet: QuickSheet) {
    return function change(open: boolean) {
      setOpened(open ? sheet : undefined)
    }
  }
  return {
    actions,
    open: setOpened,
    intent: (sheet) => sheets[sheet].intent,
    sheets:
      actions.length === 0 ? null : (
        <>
          <sheets.session.Sheet
            group={group}
            open={opened === 'session'}
            onOpenChange={onOpenChange('session')}
          />
          <sheets.person.Sheet
            groupId={group.id}
            open={opened === 'person'}
            onOpenChange={onOpenChange('person')}
          />
          <sheets.championship.Sheet
            group={group}
            open={opened === 'championship'}
            onOpenChange={onOpenChange('championship')}
          />
        </>
      ),
  }
}

/**
 * "Ações rápidas" in a group's header: one round button, so the title keeps
 * the width on a phone, opening the list. Nothing for someone who may start
 * none of it.
 */
export function QuickActionsMenu({ groupId }: { groupId: GroupId }) {
  const group = useGroup(groupId)
  if (!group) return null
  return <HeaderMenu group={group} />
}

function HeaderMenu({ group }: { group: Group }) {
  const intl = useIntl()
  const quick = useQuickActions(group)
  if (quick.actions.length === 0) return null
  function preloadAll() {
    for (const action of quick.actions) {
      if (action.kind === 'sheet') sheets[action.sheet].preload()
    }
  }
  return (
    <>
      <Menu
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'quick.title' })}
            data-testid="quick-actions"
            onPointerEnter={preloadAll}
            onFocus={preloadAll}
            onTouchStart={preloadAll}
          >
            <Zap aria-hidden="true" className="size-5" />
          </IconButton>
        }
      >
        {quick.actions.map((action) => {
          const Icon = action.icon
          const label = <FormattedMessage id={action.label} />
          const icon = <Icon aria-hidden="true" className="size-4" />
          return action.kind === 'sheet' ? (
            <MenuItem
              key={action.id}
              testId={`quick-actions-${action.id}`}
              icon={icon}
              onSelect={() => {
                quick.open(action.sheet)
              }}
            >
              {label}
            </MenuItem>
          ) : (
            <MenuLink
              key={action.id}
              testId={`quick-actions-${action.id}`}
              icon={icon}
              link={<Link {...action.link} />}
            >
              {label}
            </MenuLink>
          )
        })}
      </Menu>
      {quick.sheets}
    </>
  )
}

/**
 * The same actions as a row of buttons, for the start of the group's home:
 * every one in sight. Sideways on a phone, wrapping where there is room.
 */
export function QuickActionsStrip({
  quick,
  className,
}: {
  quick: QuickActions
  className?: string
}) {
  if (quick.actions.length === 0) return null
  return (
    <div
      className={cn('scroll-strip flex gap-2 overflow-x-auto', className)}
      data-testid="home-create"
    >
      {quick.actions.map((action) => {
        const Icon = action.icon
        const body = (
          <>
            <Icon aria-hidden="true" className="size-4" />
            <FormattedMessage id={action.label} />
          </>
        )
        return action.kind === 'sheet' ? (
          <Button
            key={action.id}
            variant="secondary"
            size="sm"
            className="shrink-0"
            data-testid={`home-create-${action.id}`}
            {...quick.intent(action.sheet)}
            onClick={() => {
              quick.open(action.sheet)
            }}
          >
            {body}
          </Button>
        ) : (
          <Link
            key={action.id}
            {...action.link}
            data-testid={`home-create-${action.id}`}
            className={cn(buttonClass({ variant: 'secondary', size: 'sm' }), 'shrink-0')}
          >
            {body}
          </Link>
        )
      })}
    </div>
  )
}
