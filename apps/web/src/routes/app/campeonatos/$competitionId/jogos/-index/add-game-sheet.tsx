import { manualStages, type Court } from '@repo/domain'
import { useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { addGame } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { fromLocal } from '@/lib/local-time'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '../../-shared/team-mark'

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function AddGameSheet(props: ComponentProps<typeof AddGameSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <AddGameSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * A game added by hand: a friendly within the league, a replay, a tiebreak.
 * Creating is a form with a button; everything about it afterwards is live.
 */
function AddGameSheetContent({
  open,
  onOpenChange,
  championship,
  courts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  championship: Championship
  courts: readonly Court[]
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const { competition } = championship
  const stages = manualStages(competition)
  const [stageId, setStageId] = useState(stages[0]?.id)
  const [home, setHome] = useState(competition.teams[0]?.id)
  const [away, setAway] = useState(competition.teams[1]?.id)
  const [round, setRound] = useState(1)
  const [day, setDay] = useState('')
  const [time, setTime] = useState('')
  const [courtId, setCourtId] = useState('')
  const [saving, setSaving] = useState(false)
  const same = home !== undefined && home === away

  async function add(): Promise<void> {
    const stage = stages.find((row) => row.id === stageId)
    if (!stage || !home || !away || same) return
    setSaving(true)
    const at = day && time ? fromLocal(day, time) : undefined
    const created = await addGame({
      competitionId: competition.id,
      stageId: stage.id,
      plan: {
        homeTeamId: home,
        awayTeamId: away,
        round,
        scheduledAt: at ?? null,
        courtId: courts.find((court) => court.id === courtId)?.id ?? null,
        postponed: null,
        refereeId: null,
      },
    })
    setSaving(false)
    if (created) onOpenChange(false)
  }

  const options = competition.teams.map((team) => ({
    value: team.id,
    label: teamName(team),
    media: <TeamMark team={team} />,
  }))

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'games.add.title' })}
      help={intl.formatMessage({ id: 'games.add.description' })}
      footer={
        <Button
          fullWidth
          pending={saving}
          disabled={same}
          data-testid="add-game"
          onClick={() => {
            void add()
          }}
        >
          <FormattedMessage id="games.add.submit" />
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        {stages.length > 1 ? (
          <Combobox
            label={intl.formatMessage({ id: 'games.stage' })}
            required
            value={stageId}
            options={stages.map((stage) => ({ value: stage.id, label: stage.name }))}
            onValueChange={setStageId}
          />
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Combobox
            label={intl.formatMessage({ id: 'game.home' })}
            required
            value={home}
            data-testid="add-home"
            options={options}
            onValueChange={setHome}
          />
          <Combobox
            label={intl.formatMessage({ id: 'game.away' })}
            required
            value={away}
            data-testid="add-away"
            {...(same ? { error: intl.formatMessage({ id: 'games.add.same' }) } : {})}
            options={options}
            onValueChange={setAway}
          />
        </div>
        <Stepper
          label={intl.formatMessage({ id: 'game.round' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'game.round.less' })}
          increaseLabel={intl.formatMessage({ id: 'game.round.more' })}
          min={1}
          max={99}
          value={round}
          onValueChange={setRound}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'game.day' })}
            value={day}
            onChange={(event) => {
              setDay(event.target.value)
            }}
          />
          <TextField
            type="time"
            label={intl.formatMessage({ id: 'game.time' })}
            value={time}
            onChange={(event) => {
              setTime(event.target.value)
            }}
          />
          <Combobox
            label={intl.formatMessage({ id: 'game.court' })}
            value={courtId}
            options={[
              { value: '', label: intl.formatMessage({ id: 'game.court.none' }) },
              ...courts.map((court) => ({ value: court.id, label: court.name })),
            ]}
            onValueChange={setCourtId}
          />
        </div>
      </div>
    </Sheet>
  )
}
