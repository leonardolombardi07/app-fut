import { type Kit } from '@repo/domain'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import {
  createCompetition,
  useCompetitions,
  type useGroup,
  useHomeGroupId,
  useStanding,
  useViewer,
} from '@/lib/data'
import { Screen } from '../-shared/screen'
import { dot } from '@/lib/punctuation'

export const Route = createFileRoute('/app/campeonatos/')({
  component: CompetitionsScreen,
})

const kits: readonly Kit[] = [
  'blue',
  'orange',
  'green',
  'yellow',
  'white',
  'black',
  'blue',
  'orange',
]
const teamCounts = ['4', '5', '6', '8'] as const

function CreateSheet({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (input: { name: string; teams: number; template: 'league' | 'cup' }) => void
}) {
  const intl = useIntl()
  const [name, setName] = useState('')
  const [teams, setTeams] = useState<(typeof teamCounts)[number]>('4')
  const [template, setTemplate] = useState<'league' | 'cup'>('league')
  const [showError, setShowError] = useState(false)
  const valid = name.trim().length >= 2
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'competitions.create.title' })}
      description={intl.formatMessage({ id: 'competitions.create.format' })}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          onCreate({ name, teams: Number(teams), template })
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'competitions.create.name' })}
          placeholder={intl.formatMessage({ id: 'competitions.create.namePlaceholder' })}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
          }}
          data-testid="competition-name"
          {...(showError && !valid
            ? { error: intl.formatMessage({ id: 'competitions.create.error' }) }
            : {})}
        />
        <Segmented
          label={intl.formatMessage({ id: 'competitions.create.template' })}
          value={template}
          onValueChange={setTemplate}
          options={[
            { value: 'league', label: intl.formatMessage({ id: 'competitions.template.league' }) },
            { value: 'cup', label: intl.formatMessage({ id: 'competitions.template.cup' }) },
          ]}
        />
        <Segmented
          label={intl.formatMessage({ id: 'competitions.create.teams' })}
          value={teams}
          onValueChange={setTeams}
          options={teamCounts.map((value) => ({
            value,
            label: intl.formatMessage(
              { id: 'competitions.create.teamsOption' },
              { count: Number(value) },
            ),
          }))}
        />
        <Button type="submit" fullWidth data-testid="competition-submit">
          <FormattedMessage id="competitions.create.submit" />
        </Button>
      </form>
    </Sheet>
  )
}

function CompetitionsScreen() {
  const intl = useIntl()
  const navigate = useNavigate()
  const viewer = useViewer()
  const competitions = useCompetitions()
  const groupId = useHomeGroupId(viewer.playerId)
  const [creating, setCreating] = useState(false)

  return (
    <Screen title={intl.formatMessage({ id: 'competitions.title' })} back={{ to: '/app/mais' }}>
      {competitions.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'competitions.empty.title' })}
          description={intl.formatMessage({ id: 'competitions.empty.description' })}
        />
      ) : (
        <ul className="flex flex-col gap-2" data-testid="competitions">
          {competitions.map((competition) => (
            <li key={competition.id}>
              <Link
                to="/app/campeonatos/$competitionId"
                params={{ competitionId: competition.id }}
                className="flex min-h-20 items-center gap-3 rounded-2xl border border-border p-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-3xl leading-none uppercase">
                    {competition.name}
                  </span>
                  <span className="mt-1 block text-sm text-text-muted">
                    <FormattedMessage id={`competitions.template.${competition.template}`} />
                    {dot}
                    <FormattedMessage
                      id="competitions.teams"
                      values={{ count: competition.teams.length }}
                    />
                  </span>
                </span>
                <Badge tone={competition.status === 'running' ? 'positive' : 'neutral'}>
                  <FormattedMessage id={`competitions.status.${competition.status}`} />
                </Badge>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {groupId === undefined ? null : (
        <CreateButton
          groupId={groupId}
          onClick={() => {
            setCreating(true)
          }}
        />
      )}
      <CreateSheet
        open={creating}
        onOpenChange={setCreating}
        onCreate={({ name, teams, template }) => {
          void createCompetition({
            name,
            format: 'society',
            template,
            ...(groupId === undefined ? {} : { groupId }),
            teams: Array.from({ length: teams }, (_, index) => ({
              name: intl.formatMessage(
                { id: 'competitions.create.teamName' },
                { number: index + 1 },
              ),
              kit: kits[index] ?? 'blue',
            })),
          }).then((competitionId) => {
            if (competitionId === undefined) return
            setCreating(false)
            void navigate({ to: '/app/campeonatos/$competitionId', params: { competitionId } })
          })
        }}
      />
    </Screen>
  )
}

/** Only admins of the current group can start a competition. */
function CreateButton({
  groupId,
  onClick,
}: {
  groupId: NonNullable<ReturnType<typeof useGroup>>['id']
  onClick: () => void
}) {
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  if (!can('competition.manage')) return null
  return (
    <Button variant="secondary" onClick={onClick} data-testid="competition-new">
      <FormattedMessage id="competitions.new" />
    </Button>
  )
}
