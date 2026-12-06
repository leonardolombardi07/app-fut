import { assignReferees, planOf, slotsOf } from '@repo/domain'
import { useMemo, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { planGames } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { useFormat } from '@/lib/format'
import { colon, dot, versus } from '@/lib/punctuation'
import { TeamMark } from '../../-shared/team-mark'
import { teamNameById, useTeamName } from '@/lib/team-label'

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function RefereeSheet(props: ComponentProps<typeof RefereeSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <RefereeSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Referees for the games that have a time and none yet: the least used one
 * who is free and has no tie to either team. A proposal, applied as one
 * change, like auto-scheduling.
 */
function RefereeSheetContent({
  open,
  onOpenChange,
  championship,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  championship: Championship
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const format = useFormat()
  const { competition, matches, teams } = championship
  const [saving, setSaving] = useState(false)
  const placements = useMemo(
    () =>
      assignReferees({
        rules: competition,
        slots: slotsOf(
          matches.filter((match) => !championship.played(match)),
          competition.matchMinutes,
        ),
      }),
    [championship, competition, matches],
  )
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'schedule.referees.title' })}
      help={intl.formatMessage({ id: 'schedule.referees.description' })}
      footer={
        <Button
          pending={saving}
          disabled={placements.length === 0}
          data-testid="referee-apply"
          onClick={() => {
            setSaving(true)
            void planGames({
              competitionId: competition.id,
              plans: placements.flatMap((placement) => {
                const match = matches.find((row) => row.id === placement.matchId)
                return match
                  ? [
                      {
                        matchId: match.id,
                        after: { ...planOf(match), refereeId: placement.refereeId },
                      },
                    ]
                  : []
              }),
            }).then((ok) => {
              setSaving(false)
              if (ok) onOpenChange(false)
            })
          }}
        >
          <FormattedMessage id="schedule.referees.apply" values={{ count: placements.length }} />
        </Button>
      }
    >
      <div className="flex flex-col gap-4" data-testid="referee-sheet">
        {competition.referees.length === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="schedule.referees.noReferees" />
          </p>
        ) : placements.length === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="schedule.referees.none" />
          </p>
        ) : (
          <ol className="flex flex-col gap-1 text-sm" data-testid="referee-preview">
            {placements.map((placement) => {
              const match = matches.find((row) => row.id === placement.matchId)
              if (!match) return null
              return (
                <li
                  key={placement.matchId}
                  className="flex min-h-10 flex-wrap items-center gap-x-2"
                >
                  <span className="flex items-center gap-1.5 font-semibold">
                    <TeamMark team={teams.get(match.homeTeamId)} />
                    {teamNameById(teamName, teams, match.homeTeamId)}
                    <span className="font-normal text-text-muted">{versus}</span>
                    <TeamMark team={teams.get(match.awayTeamId)} />
                    {teamNameById(teamName, teams, match.awayTeamId)}
                  </span>
                  {match.scheduledAt ? (
                    <span className="text-text-muted">
                      {dot}
                      {format.shortDay(match.scheduledAt)}
                    </span>
                  ) : null}
                  <span>
                    {colon}
                    {competition.referees.find((row) => row.id === placement.refereeId)?.name}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </Sheet>
  )
}
