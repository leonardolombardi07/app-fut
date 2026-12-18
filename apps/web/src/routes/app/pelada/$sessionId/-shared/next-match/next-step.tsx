import { Dialog } from '@base-ui/react/dialog'
import { keepersOf, matchResultOf, sideStart, type Bonds, type MatchPlace } from '@repo/domain'
import { ArrowLeftRight, RotateCcw, Settings, X } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import { ToastAnchor } from '@/lib/toast-region'
import { setSessionMatchLength, startSessionMatch, useStanding, useViewer } from '@/lib/data'
import { scoreText, space } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { buzz } from '../../../../-shared/match/buzz'
import { peekOver } from '../../../../-shared/peek-over'
import { withoutKeepers, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'
import { type SettingsSection } from '../settings/settings-section'
import { StartLabel } from './start-label'
import { StepBlocks } from './step-blocks'

const settingsSheet = lazySheet(() =>
  import('../settings/settings-sheet').then((module) => module.SettingsSheet),
)

/**
 * "Proxima partida", full screen. A dialog over the
 * page, so it renders its own toasts. No Save: every tap is a live write of
 * the session's plan.
 */
export function NextStep({
  open,
  onOpenChange,
  matchUp,
  squad,
  bonds,
  readOnly = false,
  start,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  /** For whoever may not run the board: the answers, no chips, no footer action. */
  readOnly?: boolean
  /**
   * Between matches, the whistle is the footer's action. Absent: "Pronto",
   * which closes the step (a match is being played, or the host has no start).
   */
  start?:
    | {
        place?: MatchPlace | undefined
        /** Another number of goals for this match alone (`null`: none). Absent: the day's rules. */
        goalLimit?: number | null | undefined
        /** Minutes picked while the last match was played, written at this whistle. Absent: the session's. */
        minutes?: number | null | undefined
        onStarted?: (() => void) | undefined
      }
    | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const viewer = useViewer()
  const { session, last } = matchUp
  const { can } = useStanding(session.groupId, viewer.playerId)
  const [settings, setSettings] = useState<SettingsSection>()
  const [starting, setStarting] = useState(false)
  const title = intl.formatMessage({ id: 'nextMatch.title' })
  /* The shared goalkeepers are seated by the match-up, never offered for a place. */
  const people = withoutKeepers(squad, keepersOf(session))

  const home = last && sideStart(last.match, last.events, 'home')
  const away = last && sideStart(last.match, last.events, 'away')

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Popup
          {...peekOver}
          className="pt-safe pb-safe fixed inset-0 z-30 flex flex-col bg-surface text-text"
          data-testid="next-step"
        >
          <ToastAnchor at="top" />
          <header className="flex items-center gap-1 border-b border-border px-4 py-2 md:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <Dialog.Title className="min-w-0 truncate font-display text-3xl leading-none uppercase">
                  {title}
                </Dialog.Title>
                <FieldHelp label={title} help={intl.formatMessage({ id: 'nextStep.help' })} />
              </div>
              {last && home && away ? (
                <p className="truncate text-sm text-text-muted" data-testid="next-step-last">
                  <FormattedMessage
                    id={last.match.status === 'live' ? 'nextMatch.now' : 'nextMatch.last'}
                  />
                  {space}
                  {teamName(home)}
                  {space}
                  {scoreText(matchResultOf(last.match, last.events).score)}
                  {space}
                  {teamName(away)}
                </p>
              ) : null}
            </div>
            {!readOnly &&
            (matchUp.keepers.pick.home !== undefined || matchUp.keepers.pick.away !== undefined) ? (
              <IconButton
                label={intl.formatMessage({ id: 'keepers.swap' })}
                data-testid="next-swap-keepers"
                onClick={() => {
                  matchUp.swapKeepers()
                }}
              >
                <ArrowLeftRight aria-hidden="true" />
              </IconButton>
            ) : null}
            {!readOnly && matchUp.touched ? (
              <IconButton
                label={intl.formatMessage({ id: 'nextMatch.reset' })}
                data-testid="next-reset"
                onClick={() => {
                  matchUp.reset()
                }}
              >
                <RotateCcw aria-hidden="true" />
              </IconButton>
            ) : null}
            {!readOnly && can('session.manage') ? (
              <IconButton
                label={intl.formatMessage({ id: 'nextMatch.rules.open' })}
                data-testid="next-rules"
                {...settingsSheet.intent}
                onClick={() => {
                  setSettings('rotation')
                }}
              >
                <Settings aria-hidden="true" />
              </IconButton>
            ) : null}
            <Dialog.Close
              render={
                <IconButton
                  label={intl.formatMessage({ id: 'common.close' })}
                  data-testid="next-step-close"
                >
                  <X aria-hidden="true" />
                </IconButton>
              }
            />
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
            <div className="@container mx-auto w-full max-w-7xl">
              <StepBlocks matchUp={matchUp} squad={people} bonds={bonds} readOnly={readOnly} />
            </div>
          </div>
          {readOnly ? null : (
            <footer className="border-t border-border px-4 py-3 md:px-6">
              <div className="mx-auto w-full max-w-md">
                {start !== undefined && !matchUp.preparing ? (
                  <Button
                    size="court"
                    fullWidth
                    pending={starting}
                    disabled={!matchUp.startable}
                    data-testid="next-step-start"
                    onClick={() => {
                      buzz([30, 50, 30])
                      setStarting(true)
                      void (async () => {
                        const { minutes } = start
                        if (minutes !== undefined && minutes !== session.matchMinutes) {
                          const written = await setSessionMatchLength({
                            sessionId: session.id,
                            matchMinutes: minutes,
                          })
                          if (!written) {
                            setStarting(false)
                            return
                          }
                        }
                        const started = await startSessionMatch({
                          sessionId: session.id,
                          ...matchUp.pair,
                          ...(start.place === undefined ? {} : { place: start.place }),
                          ...(start.goalLimit === undefined ? {} : { goalLimit: start.goalLimit }),
                        })
                        setStarting(false)
                        if (started === undefined) return
                        onOpenChange(false)
                        start.onStarted?.()
                      })()
                    }}
                  >
                    <StartLabel matchUp={matchUp} start="play.start" />
                  </Button>
                ) : (
                  <Button
                    fullWidth
                    data-testid="next-step-done"
                    onClick={() => {
                      onOpenChange(false)
                    }}
                  >
                    <FormattedMessage id="next.adjust.done" />
                  </Button>
                )}
              </div>
            </footer>
          )}
          {settings === undefined ? null : (
            <settingsSheet.Sheet
              open
              onOpenChange={(next) => {
                if (!next) setSettings(undefined)
              }}
              session={session}
              section={settings}
              onSectionChange={setSettings}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
