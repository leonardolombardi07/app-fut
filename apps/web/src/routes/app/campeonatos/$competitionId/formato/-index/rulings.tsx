import {
  fullName,
  Instant,
  PlayerId,
  RulingId,
  WithdrawalRule,
  championshipOf,
  standingRulings,
  withdrawalsOf,
  type Ruling,
  type RulingBody,
  type TableRow,
  isTableStage,
} from '@repo/domain'
import { Gavel, LogOut, MinusCircle, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextArea } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { coreSubject, cupSubject, issueRuling, usePlayers } from '@/lib/data'
import { useDescribeRuling } from '@/lib/competition/describe-ruling'
import { type Championship } from '@/lib/competition/use-championship'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { competitionTeamNameById, useTeamName } from '@/lib/team-label'
import { TeamMark } from '../../-shared/team-mark'

type Drafting = 'withdrawal' | 'points' | undefined

/**
 * Each has its author and its reason, is confirmed before it counts, and is
 * taken back by another decision, never deleted.
 */
export function Rulings({ championship }: { championship: Championship }) {
  const format = useFormat()
  const players = usePlayers([
    cupSubject(championship.competition.id),
    ...(championship.competition.groupId === undefined
      ? []
      : [coreSubject(championship.competition.groupId)]),
  ])
  const [drafting, setDrafting] = useState<Drafting>()
  const [voiding, setVoiding] = useState<Ruling>()
  const standing = standingRulings(championship.rulings)
  const tableStages = championship.competition.stages.filter(isTableStage)

  const describe = useDescribeRuling(championship.competition)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          data-testid="ruling-withdrawal"
          onClick={() => {
            setDrafting('withdrawal')
          }}
        >
          <LogOut aria-hidden="true" className="size-4" />
          <FormattedMessage id="ruling.withdrawal.open" />
        </Button>
        {tableStages.length > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            data-testid="ruling-points"
            onClick={() => {
              setDrafting('points')
            }}
          >
            <MinusCircle aria-hidden="true" className="size-4" />
            <FormattedMessage id="ruling.points.open" />
          </Button>
        ) : null}
      </div>
      {standing.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ruling.none" />
        </p>
      ) : (
        <ol
          className="divide-y divide-border rounded-2xl border border-border"
          data-testid="rulings"
        >
          {standing.map((ruling) => (
            <li key={ruling.id} className="flex items-start gap-3 p-3">
              <Gavel aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-text-muted" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{describe(ruling.body)}</p>
                <p className="text-sm">{ruling.reason}</p>
                <p className="text-xs text-text-muted">
                  {fullName(players.get(ruling.by))}
                  {dot}
                  {format.shortDay(ruling.at)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setVoiding(ruling)
                }}
              >
                <Undo2 aria-hidden="true" className="size-4" />
                <FormattedMessage id="ruling.void.open" />
              </Button>
            </li>
          ))}
        </ol>
      )}

      <RulingSheet
        championship={championship}
        drafting={drafting}
        onClose={() => {
          setDrafting(undefined)
        }}
      />
      <VoidSheet
        championship={championship}
        ruling={voiding}
        label={voiding ? describe(voiding.body) : ''}
        onClose={() => {
          setVoiding(undefined)
        }}
      />
    </div>
  )
}

/** A table as it would be with one more ruling, to show before it is made. */
function tableWith(championship: Championship, body: RulingBody): readonly TableRow[] {
  const extra: Ruling = {
    id: RulingId.parse('preview'),
    competitionId: championship.competition.id,
    at: Instant.parse(new Date().toISOString()),
    by: PlayerId.parse('preview'),
    reason: 'preview',
    body,
  }
  const view = championshipOf(championship.competition, championship.matches, championship.events, [
    ...championship.rulings,
    extra,
  ])
  return view.stages.find((state) => state.tables.length === 1)?.tables[0]?.rows ?? []
}

function RulingSheet({
  championship,
  drafting,
  onClose,
}: {
  championship: Championship
  drafting: Drafting
  onClose: () => void
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const { competition } = championship
  const gone = withdrawalsOf(championship.rulings)
  const candidates = competition.teams.filter((team) => !gone.has(team.id))
  const tableStages = competition.stages.filter(isTableStage)
  const [teamId, setTeamId] = useState(candidates[0]?.id)
  const [rule, setRule] = useState<WithdrawalRule>('byHalf')
  const [stageId, setStageId] = useState(tableStages[0]?.id)
  const [points, setPoints] = useState(-3)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  const body: RulingBody | undefined =
    teamId === undefined
      ? undefined
      : drafting === 'withdrawal'
        ? { kind: 'withdrawal', teamId, rule }
        : drafting === 'points' && stageId
          ? { kind: 'points', stageId, teamId, points }
          : undefined
  const before =
    championship.view.stages.find((state) => state.tables.length === 1)?.tables[0]?.rows ?? []
  const after = body ? tableWith(championship, body) : []
  const moves = before.flatMap((row, index) => {
    const to = after.findIndex((candidate) => candidate.teamId === row.teamId)
    return to >= 0 && to !== index ? [{ teamId: row.teamId, from: index + 1, to: to + 1 }] : []
  })

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={drafting !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({
        id: drafting === 'points' ? 'ruling.points.open' : 'ruling.withdrawal.open',
      })}
      description={intl.formatMessage({ id: 'ruling.confirmed' })}
      footer={
        <Button
          variant="danger"
          pending={saving}
          disabled={!body || reason.trim() === ''}
          data-testid="ruling-confirm"
          onClick={() => {
            if (!body) return
            setSaving(true)
            void issueRuling({ competitionId: competition.id, reason: reason.trim(), body }).then(
              (ok) => {
                setSaving(false)
                if (ok) {
                  setReason('')
                  onClose()
                }
              },
            )
          }}
        >
          <FormattedMessage id="ruling.confirm" />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Combobox
          label={intl.formatMessage({ id: 'ruling.team' })}
          required
          value={teamId}
          data-testid="ruling-team"
          options={candidates.map((team) => ({
            value: team.id,
            label: teamName(team),
            media: <TeamMark team={team} zoomable={false} />,
          }))}
          onValueChange={setTeamId}
        />
        {drafting === 'withdrawal' ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">
              <FormattedMessage id="ruling.rule" />
            </legend>
            {WithdrawalRule.options.map((option) => (
              <label
                key={option}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border p-3"
              >
                <input
                  type="radio"
                  name="withdrawal-rule"
                  value={option}
                  checked={rule === option}
                  data-testid={`ruling-rule-${option}`}
                  onChange={() => {
                    setRule(option)
                  }}
                  className="mt-1"
                />
                <span>
                  <span className="block font-semibold">
                    <FormattedMessage id={`withdrawal.${option}`} />
                  </span>
                  <span className="block text-sm text-text-muted">
                    <FormattedMessage id={`withdrawal.${option}.explain`} />
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}
        {drafting === 'points' ? (
          <>
            {tableStages.length > 1 ? (
              <Combobox
                label={intl.formatMessage({ id: 'games.stage' })}
                required
                value={stageId}
                options={tableStages.map((stage) => ({ value: stage.id, label: stage.name }))}
                onValueChange={setStageId}
              />
            ) : null}
            <Stepper
              label={intl.formatMessage({ id: 'ruling.points.amount' })}
              required
              decreaseLabel={intl.formatMessage({ id: 'ruling.points.less' })}
              increaseLabel={intl.formatMessage({ id: 'ruling.points.more' })}
              min={-30}
              max={30}
              value={points}
              onValueChange={setPoints}
            />
          </>
        ) : null}

        <section
          aria-live="polite"
          className="rounded-2xl bg-surface-muted p-3"
          data-testid="ruling-preview"
        >
          <h3 className="text-sm font-semibold">
            <FormattedMessage id="ruling.preview" />
          </h3>
          {moves.length === 0 ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="ruling.preview.none" />
            </p>
          ) : (
            <ul className="mt-1 text-sm">
              {moves.map((move) => (
                <li key={move.teamId}>
                  <FormattedMessage
                    id="ruling.preview.move"
                    values={{
                      team: competitionTeamNameById(intl, competition, move.teamId),
                      from: move.from,
                      to: move.to,
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          {drafting === 'withdrawal' ? (
            <p className="mt-2 text-xs text-text-muted">
              <FormattedMessage id="ruling.withdrawal.money" />
            </p>
          ) : null}
        </section>

        <TextArea
          label={intl.formatMessage({ id: 'ruling.reason' })}
          required
          value={reason}
          maxLength={280}
          data-testid="ruling-reason"
          onChange={(event) => {
            setReason(event.target.value)
          }}
        />
      </div>
    </Sheet>
  )
}

function VoidSheet({
  championship,
  ruling,
  label,
  onClose,
}: {
  championship: Championship
  ruling: Ruling | undefined
  label: string
  onClose: () => void
}) {
  const intl = useIntl()
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={ruling !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({ id: 'ruling.void.open' })}
      description={label}
      footer={
        <Button
          pending={saving}
          disabled={!ruling || reason.trim() === ''}
          data-testid="ruling-void-confirm"
          onClick={() => {
            if (!ruling) return
            setSaving(true)
            void issueRuling({
              competitionId: championship.competition.id,
              reason: reason.trim(),
              body: { kind: 'void', targetId: ruling.id },
            }).then((ok) => {
              setSaving(false)
              if (ok) {
                setReason('')
                onClose()
              }
            })
          }}
        >
          <FormattedMessage id="ruling.void.confirm" />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <TextArea
          label={intl.formatMessage({ id: 'ruling.reason' })}
          required
          value={reason}
          maxLength={280}
          onChange={(event) => {
            setReason(event.target.value)
          }}
        />
      </div>
    </Sheet>
  )
}
