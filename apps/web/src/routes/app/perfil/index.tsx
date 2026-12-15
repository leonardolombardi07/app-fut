import { displayName } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import {
  useOwnSubjects,
  claimProfile,
  prototypeEnabled,
  useAccountFacts,
  useHomeGroupId,
  usePlayer,
  useViewer,
  verifyIdentity,
} from '@/lib/data'
import { setAppTheme, useAppTheme } from '@/lib/theme'
import { identityShown, notificationsShown } from '@/lib/unfinished'
import { CompareLink } from '../-shared/compare-link'
import { DetailsEditor } from '../-shared/details-editor'
import { ContactEditor } from '../-shared/hiring/contact-editor'
import { NotFound } from '../-shared/not-found'
import { Screen, Section } from '../-shared/screen'
import { PlayerAvatar } from '../-shared/player-avatar'
import { pageHead } from '@/lib/head'
import { CodeCard } from '../-shared/code-card'

export const Route = createFileRoute('/app/perfil/')({
  head: () => pageHead({ title: 'meta.profile.title' }),
  component: MeScreen,
})

function MeScreen() {
  const intl = useIntl()
  const viewer = useViewer()
  const player = usePlayer(viewer.playerId, useOwnSubjects())
  const groupId = useHomeGroupId(viewer.playerId)
  const theme = useAppTheme()
  const [verifying, setVerifying] = useState(false)
  const account = useAccountFacts(viewer.playerId, useOwnSubjects())

  if (!player) return <NotFound />
  const claimed = account.claimed
  const verified = account.claimed && account.identityVerified

  return (
    <Screen
      title={intl.formatMessage({ id: 'me.title' })}
      back={{ to: '/app/voce' }}
      actions={
        groupId === undefined ? undefined : <CompareLink groupId={groupId} playerId={player.id} />
      }
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4">
          <header className="flex items-center gap-4">
            <PlayerAvatar player={player} size="lg" testId="player-photo" />
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-semibold">{displayName(player)}</h2>
              <p className="text-text-muted">
                <FormattedMessage id={`position.${player.position ?? 'none'}`} />
              </p>
            </div>
          </header>
          <Link
            to="/app/jogador/$playerId"
            params={{ playerId: player.id }}
            className={buttonClass({ variant: 'secondary' })}
          >
            <FormattedMessage id="me.view" />
          </Link>

          {/* Trust is the base register: plain statuses, no celebration. */}
          <Section title={intl.formatMessage({ id: 'me.verify.title' })}>
            <Card className="divide-y divide-border py-1">
              <div className="flex min-h-14 items-center justify-between gap-3 py-2">
                <span className="font-semibold">
                  <FormattedMessage
                    id={prototypeEnabled ? 'me.verify.phone' : 'me.verify.account'}
                  />
                </span>
                {claimed ? (
                  <Badge tone="positive">
                    <FormattedMessage
                      id={prototypeEnabled ? 'me.verify.phone.done' : 'me.verify.account.done'}
                    />
                  </Badge>
                ) : (
                  <Button
                    size="sm"
                    data-testid="me-claim"
                    onClick={() => {
                      void claimProfile({ playerId: player.id })
                    }}
                  >
                    <FormattedMessage
                      id={prototypeEnabled ? 'me.verify.phone.action' : 'me.verify.account.action'}
                    />
                  </Button>
                )}
              </div>
              {identityShown ? (
                <IdentityRow
                  verified={verified}
                  onVerify={() => {
                    setVerifying(true)
                  }}
                />
              ) : null}
            </Card>
          </Section>

          <CodeCard player={player} claimed={claimed} />

          <DetailsEditor player={player} />
          <ContactEditor player={player} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {notificationsShown ? <Notifications /> : null}

          <Section title={intl.formatMessage({ id: 'me.appearance.title' })}>
            <Segmented
              label={intl.formatMessage({ id: 'me.appearance.title' })}
              value={theme}
              onValueChange={setAppTheme}
              options={[
                { value: 'light', label: intl.formatMessage({ id: 'me.appearance.light' }) },
                { value: 'dark', label: intl.formatMessage({ id: 'me.appearance.dark' }) },
              ]}
            />
          </Section>
        </div>
      </div>

      {identityShown ? (
        <Sheet
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          open={verifying}
          onOpenChange={setVerifying}
          title={intl.formatMessage({ id: 'me.verify.identity.action' })}
          description={intl.formatMessage({ id: 'me.verify.identity.hint' })}
          footer={
            <Button
              fullWidth
              data-testid="me-verify-simulate"
              onClick={() => {
                void verifyIdentity({ playerId: player.id })
                setVerifying(false)
              }}
            >
              <FormattedMessage id="me.verify.identity.simulate" />
            </Button>
          }
        />
      ) : null}
    </Screen>
  )
}

/** Shown with the identity area only (`identityShown`). */
function IdentityRow({ verified, onVerify }: { verified: boolean; onVerify: () => void }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 py-2">
      <span className="font-semibold">
        <FormattedMessage id="me.verify.identity" />
      </span>
      {verified ? (
        <Badge tone="positive">
          <FormattedMessage id="me.verify.identity.done" />
        </Badge>
      ) : !prototypeEnabled ? (
        /* Turned on for a real preview: no partner checks documents yet, and the real API refuses the simulated check. */
        <span className="text-sm text-text-muted" data-testid="me-verify-unavailable">
          <FormattedMessage id="me.verify.identity.unavailable" />
        </span>
      ) : (
        <Button size="sm" variant="secondary" data-testid="me-verify" onClick={onVerify}>
          <FormattedMessage id="me.verify.identity.action" />
        </Button>
      )}
    </div>
  )
}

/** Shown with the notifications area only (`notificationsShown`). */
function Notifications() {
  const intl = useIntl()
  /* Channel preferences are local for now; the notification router comes with the backend. */
  const [push, setPush] = useState(true)
  const [whatsapp, setWhatsapp] = useState(true)
  const [sms, setSms] = useState(false)
  return (
    <Section
      title={intl.formatMessage({ id: 'me.notifications.title' })}
      help={intl.formatMessage({ id: 'me.notifications.note' })}
    >
      <Card className="divide-y divide-border py-1">
        <Switch
          label={intl.formatMessage({ id: 'me.notifications.push' })}
          help={intl.formatMessage({ id: 'me.notifications.push.hint' })}
          checked={push}
          onCheckedChange={setPush}
        />
        <Switch
          label={intl.formatMessage({ id: 'me.notifications.whatsapp' })}
          help={intl.formatMessage({ id: 'me.notifications.whatsapp.hint' })}
          checked={whatsapp}
          onCheckedChange={setWhatsapp}
        />
        <Switch
          label={intl.formatMessage({ id: 'me.notifications.sms' })}
          help={intl.formatMessage({ id: 'me.notifications.sms.hint' })}
          checked={sms}
          onCheckedChange={setSms}
        />
      </Card>
    </Section>
  )
}
