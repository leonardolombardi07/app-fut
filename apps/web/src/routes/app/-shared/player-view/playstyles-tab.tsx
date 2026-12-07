import {
  isCustomPlaystyle,
  playstyleKey,
  playstyleLimit,
  type AnyPlaystyle,
  type CustomPlaystyle,
  type Membership,
  type Player,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Layers, Pencil } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import { setPlaystyles } from '@/lib/data'
import { Section } from '../screen'
import { PlaystylePicker, playstyleIconOf } from '../skill/playstyle-picker'

/* Writing a playstyle of the group's own is rare: its sheet loads when opened. */
const playstyleSheet = lazySheet(() =>
  import('../skill/playstyle-sheet').then((module) => module.PlaystyleSheet),
)

function PlaystyleCard({
  playstyle,
  onEdit,
}: {
  playstyle: AnyPlaystyle
  /** Only a playstyle the group wrote can be rewritten. */
  onEdit?: (playstyle: CustomPlaystyle) => void
}) {
  const intl = useIntl()
  const Icon = playstyleIconOf(playstyle)
  const custom = isCustomPlaystyle(playstyle) ? playstyle : undefined
  const title = isCustomPlaystyle(playstyle) ? (
    playstyle.label
  ) : (
    <FormattedMessage id={`playstyle.${playstyle}`} />
  )
  const about = isCustomPlaystyle(playstyle) ? (
    playstyle.about
  ) : (
    <FormattedMessage id={`playstyle.${playstyle}.about`} />
  )
  return (
    <li>
      <Card className="flex h-full gap-4" data-testid={`playstyle-${playstyleKey(playstyle)}`}>
        <Icon aria-hidden="true" className="size-8 shrink-0 text-action" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="text-lg font-semibold break-words">{title}</h3>
          {about === undefined ? null : <p className="text-text-muted break-words">{about}</p>}
        </div>
        {custom !== undefined && onEdit !== undefined ? (
          <IconButton
            label={intl.formatMessage({ id: 'playstyles.custom.editOne' }, { name: custom.label })}
            className="-mt-2 -mr-2"
            data-testid={`playstyle-edit-${custom.id}`}
            onClick={() => {
              onEdit(custom)
            }}
          >
            <Pencil aria-hidden="true" className="size-5" />
          </IconButton>
        ) : null}
      </Card>
    </li>
  )
}

/** What the form is open for: a new playstyle, or one being rewritten. */
type Writing = { kind: 'closed' } | { kind: 'new' } | { kind: 'edit'; playstyle: CustomPlaystyle }

/** What the player is known for here. Organizers mark them; nothing is computed from them. */
export function PlaystylesTab({
  membership,
  player,
  canEdit,
}: {
  membership: Membership | undefined
  player: Player
  canEdit: boolean
}) {
  const intl = useIntl()
  const [writing, setWriting] = useState<Writing>({ kind: 'closed' })
  const chosen = membership?.playstyles ?? []

  function shown(onEdit?: (playstyle: CustomPlaystyle) => void) {
    return (
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-text-muted">
            <FormattedMessage id="playstyles.hint" />
          </p>
          {membership === undefined ? null : (
            /* The whole group's abilities, as a deck to discover. */
            <Link
              to="/app/grupo/$groupId/habilidades"
              params={{ groupId: membership.groupId }}
              data-testid="playstyles-deck"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-action underline-offset-4 hover:underline md:min-h-0"
            >
              <Layers aria-hidden="true" className="size-4" />
              <FormattedMessage id="playstyles.openDeck" />
            </Link>
          )}
        </div>
        {chosen.length === 0 ? (
          <EmptyState title={intl.formatMessage({ id: 'playstyles.empty' })} />
        ) : (
          <ul className="grid grid-cols-1 gap-4 @2xl:grid-cols-2" data-testid="playstyles">
            {chosen.map((playstyle) => (
              <PlaystyleCard
                key={playstyleKey(playstyle)}
                playstyle={playstyle}
                {...(onEdit === undefined ? {} : { onEdit })}
              />
            ))}
          </ul>
        )}
      </div>
    )
  }

  if (!canEdit || membership === undefined) return shown()
  const membershipId = membership.id

  /** Each change is a live write to the membership. */
  function save(playstyles: AnyPlaystyle[]) {
    void setPlaystyles({ membershipId, playstyles })
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 @4xl:grid-cols-3">
      <div className="min-w-0 @4xl:col-span-2">
        {shown((playstyle) => {
          setWriting({ kind: 'edit', playstyle })
        })}
      </div>
      <Section title={intl.formatMessage({ id: 'playstyles.edit' })}>
        <Card className="flex flex-col gap-3" data-testid="playstyles-picker">
          <p className="text-sm text-text-muted">
            <FormattedMessage
              id={chosen.length >= playstyleLimit ? 'playstyles.full' : 'playstyles.editHint'}
              values={{ limit: playstyleLimit }}
            />
          </p>
          <PlaystylePicker
            position={player.position}
            value={chosen}
            onChange={save}
            onCreate={() => {
              setWriting({ kind: 'new' })
            }}
          />
        </Card>
      </Section>
      <playstyleSheet.Sheet
        open={writing.kind !== 'closed'}
        onOpenChange={(open) => {
          if (!open) setWriting({ kind: 'closed' })
        }}
        current={writing.kind === 'edit' ? writing.playstyle : undefined}
        onKeep={(playstyle) => {
          const key = playstyleKey(playstyle)
          save(
            chosen.some((style) => playstyleKey(style) === key)
              ? chosen.map((style) => (playstyleKey(style) === key ? playstyle : style))
              : [...chosen, playstyle],
          )
          setWriting({ kind: 'closed' })
        }}
      />
    </div>
  )
}
