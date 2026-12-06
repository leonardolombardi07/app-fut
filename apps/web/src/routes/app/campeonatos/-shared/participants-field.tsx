import { type GroupId, type PlayerId } from '@repo/domain'
import { ChevronRight, Users } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chrome, control } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { usePlayers } from '@/lib/data'
import { Faces } from '../../-shared/stats/faces'
import { PlayersField } from './entrants'

/** How many faces the field shows before the count says the rest. */
const facesShown = 5

/**
 * Who plays the new championship, as one line of the form: their faces and
 * how many. The list itself is a second dialog over the form, as a pelada's
 * "Lista de participantes" is, so the form stays short however big the group.
 */
export function ParticipantsField({
  groupId,
  players,
  onChange,
}: {
  groupId: GroupId
  players: readonly PlayerId[]
  onChange: (players: PlayerId[]) => void
}) {
  const intl = useIntl()
  const id = useId()
  const labelId = useId()
  const valueId = useId()
  const people = usePlayers()
  const [open, setOpen] = useState(false)

  return (
    <>
      <Chrome
        id={id}
        labelId={labelId}
        label={intl.formatMessage({ id: 'championship.new.playersTitle' })}
        help={intl.formatMessage({ id: 'championship.new.playersHint' })}
      >
        <button
          id={id}
          type="button"
          aria-haspopup="dialog"
          aria-labelledby={`${labelId} ${valueId}`}
          data-testid="championship-participants"
          className={cn(
            control,
            'flex min-h-14 cursor-pointer items-center gap-3 py-2 text-left hover:border-text-muted',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
          )}
          onClick={() => {
            setOpen(true)
          }}
        >
          {players.length === 0 ? (
            <Users aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
          ) : (
            <Faces ids={players.slice(0, facesShown)} players={people} />
          )}
          <span id={valueId} className="flex min-w-0 flex-1 flex-col">
            <span
              className={cn('truncate', players.length === 0 ? 'text-text-muted' : 'font-semibold')}
            >
              <FormattedMessage
                id="championship.new.participants.count"
                values={{ count: players.length }}
              />
            </span>
            <span className="truncate text-sm text-text-muted">
              <FormattedMessage id="championship.new.participants.open" />
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
        </button>
      </Chrome>
      <ParticipantsSheet
        open={open}
        onOpenChange={setOpen}
        groupId={groupId}
        players={players}
        onChange={onChange}
      />
    </>
  )
}

/**
 * The list of who plays, over the new-championship form: side sheet from
 * tablet width up, bottom sheet on a phone. Picks reach the form's draft as
 * they are made; nothing is saved until the championship is created.
 */
function ParticipantsSheet({
  open,
  onOpenChange,
  groupId,
  players,
  onChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: GroupId
  players: readonly PlayerId[]
  onChange: (players: PlayerId[]) => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={intl.formatMessage({ id: 'board.participants' })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="championship-participants-sheet"
      footer={
        <div className="flex justify-end">
          <Button
            className="w-full md:w-auto"
            data-testid="championship-participants-done"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="championship.new.participants.done" />
          </Button>
        </div>
      }
    >
      {/*
        Opened from inside the new-championship form: a submit from in here
        (Enter in a search box) bubbles up the React tree, across the portal,
        to that form. It stops here.
      */}
      <div
        className="@container"
        onSubmit={(event) => {
          event.stopPropagation()
        }}
      >
        <PlayersField groupId={groupId} players={players} hintBehindHelp onChange={onChange} />
      </div>
    </Sheet>
  )
}
