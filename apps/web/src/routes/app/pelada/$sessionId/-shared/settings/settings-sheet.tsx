import {
  rotationRulesOf,
  samePlace,
  sameRotationRules,
  sessionTimesOf,
  type RotationRules,
  type Session,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import {
  cancelSession,
  renameSession,
  setSessionAddress,
  setSessionPlaces,
  setSessionRules,
  setSessionTimes,
  useGroup,
} from '@/lib/data'
import {
  PlacesEditor,
  storedPlaces,
  type PlacesDraft,
} from '../../../../-shared/places/places-sheet'
import { RotationRulesFields } from '../../../../-shared/rotation-rules-fields'
import { DeleteSession } from '../../../../-shared/session-menu'
import { SessionRules, nameOf, rulesOf, type RulesDraft } from '../session-rules'
import {
  TimesForm,
  readTimes,
  sameTimes,
  timesDraftOf,
  timesProblemOf,
  type TimesDraft,
} from '../session-times/times-form'
import { AddressSetting } from '../../../../-shared/address-setting'
import { type SettingsSection } from './settings-section'

/** What was changed in the form and not yet saved; a part left alone is absent. */
type Drafts = {
  rules?: RulesDraft
  times?: TimesDraft
  places?: PlacesDraft
  /** `null` follows the group's rules. */
  rotation?: RotationRules | null
}

function sameRotation(a: RotationRules | null, b: RotationRules | null): boolean {
  return a === null || b === null ? a === b : sameRotationRules(a, b)
}

function sameRules(a: RulesDraft, b: RulesDraft): boolean {
  return (
    nameOf(a) === nameOf(b) &&
    a.playersPerTeam === b.playersPerTeam &&
    a.matchMinutes === b.matchMinutes &&
    a.capacity === b.capacity
  )
}

function samePlaces(a: PlacesDraft, b: PlacesDraft): boolean {
  return samePlace(a.main, b.main) && JSON.stringify(a.list) === JSON.stringify(b.list)
}

/** The parts that differ from what is stored now. */
function changesOf(drafts: Drafts, session: Session): Drafts {
  const { rules, times, places, rotation } = drafts
  const readBack = times === undefined ? undefined : readTimes(times, session)
  return {
    ...(rules === undefined || sameRules(rules, rulesOf(session)) ? {} : { rules }),
    ...(times === undefined ||
    (readBack !== undefined && sameTimes(readBack, sessionTimesOf(session)))
      ? {}
      : { times }),
    ...(places === undefined || samePlaces(places, storedPlaces({ kind: 'session', session }))
      ? {}
      : { places }),
    ...(rotation === undefined || sameRotation(rotation, session.rotation ?? null)
      ? {}
      : { rotation }),
  }
}

/**
 * Sends what changed, each part as its own command, and says which parts
 * were saved.
 */
async function save(session: Session, changes: Drafts): Promise<Record<keyof Drafts, boolean>> {
  const { rules, times, places, rotation } = changes
  const before = rulesOf(session)
  const renamed =
    rules === undefined || nameOf(rules) === nameOf(before)
      ? true
      : renameSession({ sessionId: session.id, name: nameOf(rules) })
  /* How it is played and how it rotates are one command: sent once, with what changed of each. */
  const played =
    rules === undefined
      ? {}
      : {
          ...(rules.playersPerTeam === before.playersPerTeam
            ? {}
            : { playersPerTeam: rules.playersPerTeam }),
          ...(rules.matchMinutes === before.matchMinutes
            ? {}
            : { matchMinutes: rules.matchMinutes }),
          ...(rules.capacity === before.capacity ? {} : { capacity: rules.capacity }),
        }
  const ruled =
    Object.keys(played).length === 0 && rotation === undefined
      ? true
      : setSessionRules({
          sessionId: session.id,
          ...played,
          ...(rotation === undefined ? {} : { rotation }),
        })
  const timesRead = times === undefined ? undefined : readTimes(times, session)
  const timesSaved =
    times === undefined
      ? true
      : timesRead === undefined
        ? false
        : setSessionTimes({ sessionId: session.id, times: timesRead })
  const placesSaved =
    places === undefined
      ? true
      : places.main === undefined
        ? false
        : setSessionPlaces({
            sessionId: session.id,
            places: { main: places.main, uses: places.list },
          })
  const [renameOk, ruledOk, timesOk, placesOk] = await Promise.all([
    renamed,
    ruled,
    timesSaved,
    placesSaved,
  ])
  return {
    rules: renameOk && ruledOk,
    times: timesOk,
    places: placesOk,
    rotation: ruledOk,
  }
}

/**
 * Everything an organizer sets about one pelada, in one sheet: how it is
 * played, when, where, how its matches rotate, and calling it off or deleting
 * it. The header opens it at the part that was tapped (its date, its pin, its
 * cog; the next match's cog opens the rotation). The parts
 * are one form, saved with the button in the footer (C10.4.3, asked for by
 * the product owner over live edits); closing with changes not saved asks
 * first. Calling the day off and deleting it act at once, each asking first.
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
  const [drafts, setDrafts] = useState<Drafts>({})
  const [saving, setSaving] = useState(false)
  const [asking, setAsking] = useState(false)
  const group = useGroup(session.groupId)
  /* The day's own rules, or `null` while it follows its group. */
  const rotation = drafts.rotation === undefined ? (session.rotation ?? null) : drafts.rotation
  /* A called-off day has nothing left to set: only deleting it. */
  const cancelled = session.status === 'cancelled'
  const changes = changesOf(drafts, session)
  const dirty = Object.keys(changes).length > 0
  const timesProblem =
    changes.times === undefined ? undefined : timesProblemOf(changes.times, session)

  function close(): void {
    setDrafts({})
    setAsking(false)
    onOpenChange(false)
  }

  function onSave(): void {
    setSaving(true)
    void save(session, changes).then((saved) => {
      setSaving(false)
      /* What did not go through stays in the form, with the way to try again. */
      const left: Drafts = {
        ...(saved.rules || changes.rules === undefined ? {} : { rules: changes.rules }),
        ...(saved.times || changes.times === undefined ? {} : { times: changes.times }),
        ...(saved.places || changes.places === undefined ? {} : { places: changes.places }),
        ...(saved.rotation || changes.rotation === undefined ? {} : { rotation: changes.rotation }),
      }
      if (Object.keys(left).length === 0) close()
      else setDrafts(left)
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={(next) => {
        if (next || !dirty) {
          if (!next) setDrafts({})
          onOpenChange(next)
        } else {
          setAsking(true)
        }
      }}
      title={intl.formatMessage({ id: 'rules.title' })}
      testId="session-settings"
      {...(cancelled
        ? {}
        : {
            footer: (
              <div className="flex flex-col gap-2">
                {timesProblem === undefined ? (
                  dirty ? (
                    <p className="text-sm text-text-muted" data-testid="settings-unsaved">
                      <FormattedMessage id="rules.unsaved" />
                    </p>
                  ) : null
                ) : (
                  <p className="text-sm text-danger" data-testid="settings-invalid">
                    <FormattedMessage id="rules.invalid.times" />
                  </p>
                )}
                <Button
                  fullWidth
                  disabled={!dirty || saving || timesProblem !== undefined}
                  data-testid="settings-save"
                  onClick={onSave}
                >
                  <FormattedMessage id={saving ? 'rules.saving' : 'rules.save'} />
                </Button>
              </div>
            ),
          })}
    >
      {!open ? null : cancelled ? (
        <div className="flex flex-col gap-6">
          {/* A day called off keeps its address until someone takes it away. */}
          {session.slug === undefined ? null : (
            <AddressSetting
              kind="session"
              ownerId={session.id}
              slug={session.slug}
              edit="remove"
              onSave={(slug) => setSessionAddress({ sessionId: session.id, slug })}
            />
          )}
          <Danger session={session} />
        </div>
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
            {
              value: 'rotation',
              label: intl.formatMessage({ id: 'rules.section.rotation' }),
              testId: 'settings-rotation',
            },
          ]}
        >
          <TabPanel value="general" className="flex flex-col gap-6">
            <SessionRules
              session={session}
              value={drafts.rules ?? rulesOf(session)}
              onChange={(rules) => {
                setDrafts({ ...drafts, rules })
              }}
            />
            <AddressSetting
              kind="session"
              ownerId={session.id}
              slug={session.slug}
              edit="any"
              onSave={(slug) => setSessionAddress({ sessionId: session.id, slug })}
            />
            <Danger session={session} />
          </TabPanel>
          <TabPanel value="times">
            <TimesForm
              session={session}
              value={drafts.times ?? timesDraftOf(session)}
              onChange={(times) => {
                setDrafts({ ...drafts, times })
              }}
            />
          </TabPanel>
          <TabPanel value="places" className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">
              <FormattedMessage id="places.description.session" />
            </p>
            <PlacesEditor
              target={{ kind: 'session', session }}
              form={{
                value: drafts.places ?? storedPlaces({ kind: 'session', session }),
                onChange: (places) => {
                  setDrafts({ ...drafts, places })
                },
              }}
            />
          </TabPanel>
          <TabPanel value="rotation" className="flex flex-col gap-4">
            <Switch
              label={intl.formatMessage({ id: 'rotation.followGroup' })}
              help={intl.formatMessage({ id: 'rotation.followGroup.help' })}
              checked={rotation === null}
              onCheckedChange={(follows) => {
                /* Rules of its own start as the ones it was following. */
                setDrafts({
                  ...drafts,
                  rotation: follows ? null : rotationRulesOf(undefined, group),
                })
              }}
            />
            <RotationRulesFields
              testId="settings-rotation-rules"
              disabled={rotation === null}
              value={rotation ?? rotationRulesOf(undefined, group)}
              onChange={(next) => {
                setDrafts({ ...drafts, rotation: next })
              }}
            />
          </TabPanel>
        </Tabs>
      )}
      {/*
        Closing with changes not saved asks first: the form is the one place
        they live. Inside the sheet, so Escape answers the question and not
        the sheet under it.
      */}
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={asking}
        onOpenChange={(next) => {
          if (!next) setAsking(false)
        }}
        title={intl.formatMessage({ id: 'rules.discard.title' })}
        description={intl.formatMessage({ id: 'rules.discard.description' })}
        testId="settings-discard"
        footer={
          /* Stacked on a phone, the way back last, nearest the thumb; side by side from there. */
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="danger" data-testid="settings-discard-confirm" onClick={close}>
              <FormattedMessage id="rules.discard.confirm" />
            </Button>
            <Button
              variant="secondary"
              data-testid="settings-discard-stay"
              onClick={() => {
                setAsking(false)
              }}
            >
              <FormattedMessage id="rules.discard.stay" />
            </Button>
          </div>
        }
      />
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
