import { parseRosterText, type ImportedRow } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Hand, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { TextArea } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { addPlayers, useGroup, useMemberships, usePlayers, useViewer } from '@/lib/data'
import { Screen } from '../../../-shared/screen'

export const Route = createFileRoute('/app/grupo/$groupId/importar/')({
  component: ImportScreen,
})

/* A realistic messy list, so the flow can be tried without leaving the app. */
const example = [
  'PELADA DE QUINTA 21h - Quadra do Aterro',
  'Valor: R$ 30',
  '',
  '1. Léo',
  '2) pedro henrique',
  '3 - André (goleiro)',
  '4. Thiaguinho (convidado do Léo)',
  '5. Renan',
  '6. Bira',
  '',
  'Goleiros:',
  '1. Paulão',
].join('\n')

type Step =
  { kind: 'paste' } | { kind: 'review'; rows: ImportedRow[] } | { kind: 'done'; added: number }

function ImportScreen() {
  const intl = useIntl()
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const [text, setText] = useState('')
  const [step, setStep] = useState<Step>({ kind: 'paste' })
  const [emptyResult, setEmptyResult] = useState(false)

  /* Names already in the group, so the review can tell new people from known ones. */
  const known = useMemo(() => {
    const names = new Set<string>()
    for (const membership of memberships) {
      const player = players.get(membership.playerId)
      if (!player) continue
      names.add(player.name.toLowerCase())
      if (player.nickname !== undefined) names.add(player.nickname.toLowerCase())
      const first = player.name.split(' ')[0]
      if (first !== undefined) names.add(first.toLowerCase())
    }
    return names
  }, [memberships, players])

  function read() {
    const rows = parseRosterText(text)
    if (rows.length === 0) {
      setEmptyResult(true)
      return
    }
    setEmptyResult(false)
    setStep({ kind: 'review', rows })
  }

  const fresh =
    step.kind === 'review' ? step.rows.filter((row) => !known.has(row.name.toLowerCase())) : []

  return (
    <Screen
      kicker={group?.name ?? ''}
      title={intl.formatMessage({ id: 'import.title' })}
      back={{ to: '/app/grupo/$groupId/elenco', params: { groupId } }}
    >
      {step.kind === 'paste' ? (
        <>
          <div>
            <h2 className="text-xl font-semibold">
              <FormattedMessage id="import.step.paste" />
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              <FormattedMessage id="import.step.pasteHint" />
            </p>
          </div>
          <TextArea
            label={intl.formatMessage({ id: 'import.field' })}
            placeholder={intl.formatMessage({ id: 'import.placeholder' })}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
            }}
            rows={10}
            data-testid="import-text"
            {...(emptyResult ? { error: intl.formatMessage({ id: 'import.empty' }) } : {})}
          />
          <Button fullWidth disabled={text.trim() === ''} onClick={read} data-testid="import-read">
            <FormattedMessage id="import.read" />
          </Button>
          <Button
            variant="ghost"
            data-testid="import-example"
            onClick={() => {
              setText(example)
            }}
          >
            <FormattedMessage id="import.example" />
          </Button>
          <p className="text-center text-xs text-text-muted">
            <FormattedMessage id="import.ai" />
          </p>
        </>
      ) : null}

      {step.kind === 'review' ? (
        <>
          <div>
            <h2 className="text-xl font-semibold">
              <FormattedMessage id="import.review" />
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              <FormattedMessage id="import.found" values={{ count: step.rows.length }} />
            </p>
          </div>
          <ul className="divide-y divide-border" data-testid="import-rows">
            {step.rows.map((row) => {
              const isKnown = known.has(row.name.toLowerCase())
              return (
                <li key={row.name} className="flex min-h-14 items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{row.name}</p>
                    {row.note === undefined ? null : (
                      <p className="truncate text-sm text-text-muted">{row.note}</p>
                    )}
                  </div>
                  {row.position === 'goalkeeper' ? (
                    <Badge>
                      <FormattedMessage id="import.goalkeeper" />
                    </Badge>
                  ) : null}
                  <Badge tone={isKnown ? 'neutral' : 'positive'}>
                    {isKnown ? (
                      <FormattedMessage id="import.known" />
                    ) : (
                      <FormattedMessage id="import.new" />
                    )}
                  </Badge>
                  <IconButton
                    label={intl.formatMessage({ id: 'import.toggleKeeper' }, { name: row.name })}
                    aria-pressed={row.position === 'goalkeeper'}
                    onClick={() => {
                      setStep({
                        kind: 'review',
                        rows: step.rows.map((other) =>
                          other.name === row.name
                            ? {
                                ...other,
                                position:
                                  other.position === 'goalkeeper' ? undefined : 'goalkeeper',
                              }
                            : other,
                        ),
                      })
                    }}
                  >
                    <Hand aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={intl.formatMessage({ id: 'import.remove' }, { name: row.name })}
                    onClick={() => {
                      setStep({
                        kind: 'review',
                        rows: step.rows.filter((other) => other.name !== row.name),
                      })
                    }}
                  >
                    <X aria-hidden="true" />
                  </IconButton>
                </li>
              )
            })}
          </ul>
          <Button
            fullWidth
            disabled={fresh.length === 0}
            data-testid="import-confirm"
            onClick={() => {
              addPlayers({
                groupId,
                invitedBy: viewer.playerId,
                players: fresh.map((row) => ({
                  name: row.name,
                  ...(row.position === undefined ? {} : { position: row.position }),
                })),
              })
              setStep({ kind: 'done', added: fresh.length })
            }}
          >
            <FormattedMessage id="import.confirm" values={{ count: fresh.length }} />
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setStep({ kind: 'paste' })
            }}
          >
            <FormattedMessage id="import.back" />
          </Button>
        </>
      ) : null}

      {step.kind === 'done' ? (
        <div className="flex flex-col gap-4 py-8 text-center" data-testid="import-done">
          <p role="status" className="text-2xl font-semibold">
            <FormattedMessage id="import.done" values={{ count: step.added }} />
          </p>
          <Link
            to="/app/grupo/$groupId/elenco"
            params={{ groupId }}
            className={buttonClass({ fullWidth: true })}
          >
            <FormattedMessage id="roster.title" />
          </Link>
        </div>
      ) : null}
    </Screen>
  )
}
