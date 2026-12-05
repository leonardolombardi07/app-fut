import { type Session } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { cancelSession } from '@/lib/data'
import { PlacesEditor } from '../../../../-shared/places/places-sheet'
import { DeleteSession } from '../../../../-shared/session-menu'
import { SessionRules } from '../session-rules'
import { TimesForm } from '../session-times/times-form'
import { type SettingsSection } from './settings-section'

/**
 * Everything an organizer sets about one pelada, in one sheet: how it is
 * played, when, where, and calling it off or deleting it. The header opens it
 * at the part that was tapped (its date, its pin, its cog). Each part applies
 * as it is set (architecture.md section 19), except the dates, a form that
 * saves its four times together (section 18): its save sits in the footer
 * while that part is open.
 */
export function SettingsSheet({
  open,
  onOpenChange,
  session,
  section,
  onSectionChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session
  section: SettingsSection
  onSectionChange: (section: SettingsSection) => void
}) {
  const intl = useIntl()
  /* A called-off day has nothing left to set: only deleting it. */
  const cancelled = session.status === 'cancelled'
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'rules.title' })}
      testId="session-settings"
    >
      {!open ? null : cancelled ? (
        <Danger session={session} />
      ) : (
        <Tabs
          label={intl.formatMessage({ id: 'rules.title' })}
          value={section}
          onValueChange={onSectionChange}
          items={[
            {
              value: 'general',
              label: intl.formatMessage({ id: 'rules.section.general' }),
              testId: 'settings-general',
            },
            {
              value: 'times',
              label: intl.formatMessage({ id: 'rules.section.times' }),
              testId: 'settings-times',
            },
            {
              value: 'places',
              label: intl.formatMessage({ id: 'rules.section.places' }),
              testId: 'settings-places',
            },
          ]}
        >
          <TabPanel value="general" className="flex flex-col gap-6">
            <SessionRules session={session} />
            <Danger session={session} />
          </TabPanel>
          <TabPanel value="times">
            <TimesForm
              session={session}
              onDone={() => {
                onOpenChange(false)
              }}
            />
          </TabPanel>
          <TabPanel value="places" className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">
              <FormattedMessage id="places.description.session" />
            </p>
            <PlacesEditor target={{ kind: 'session', session }} />
          </TabPanel>
        </Tabs>
      )}
    </Sheet>
  )
}

/**
 * What cannot be taken back, apart from the rest and last: calling the day
 * off (people are told) and deleting it. Each asks first.
 */
function Danger({ session }: { session: Session }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [cancelling, setCancelling] = useState(false)
  /* The question reads the pelada's answers and money: only once someone asks it. */
  const [deleting, setDeleting] = useState<boolean>()
  const cancels = session.status === 'scheduled'
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-2xl border border-danger p-4"
      data-testid="settings-danger"
    >
      <h3 id={headingId} className="text-sm font-semibold text-danger uppercase">
        <FormattedMessage id="rules.danger" />
      </h3>
      {cancels ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-text-muted">
            <FormattedMessage id="rules.cancel.hint" />
          </p>
          <Button
            variant="secondary"
            data-testid="session-cancel"
            onClick={() => {
              setCancelling(true)
            }}
          >
            <FormattedMessage id="session.cancel" />
          </Button>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <p className="text-sm text-text-muted">
          <FormattedMessage id="rules.delete.hint" />
        </p>
        <Button
          variant="danger"
          data-testid={`session-delete-${session.id}`}
          onClick={() => {
            setDeleting(true)
          }}
        >
          <FormattedMessage id="delete.session.action" />
        </Button>
      </div>

      {/* Calling a session off reaches everyone who confirmed, so it asks first. */}
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={cancelling}
        onOpenChange={setCancelling}
        title={intl.formatMessage({ id: 'session.cancel.title' })}
        description={intl.formatMessage({ id: 'session.cancel.description' })}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              variant="danger"
              fullWidth
              data-testid="session-cancel-confirm"
              onClick={() => {
                void cancelSession({ sessionId: session.id }).then((cancelled) => {
                  setCancelling(false)
                  if (cancelled) {
                    void navigate({
                      to: '/app/grupo/$groupId/peladas',
                      params: { groupId: session.groupId },
                    })
                  }
                })
              }}
            >
              <FormattedMessage id="session.cancel.confirm" />
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setCancelling(false)
              }}
            >
              <FormattedMessage id="session.cancel.keep" />
            </Button>
          </div>
        }
      />
      {deleting === undefined ? null : (
        <DeleteSession session={session} open={deleting} onOpenChange={setDeleting} leave />
      )}
    </section>
  )
}
