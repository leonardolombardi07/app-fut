import { isPublished, type Competition, type GroupId } from '@repo/domain'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { setCompetitionAddress, setCompetitionDescription, updateCompetition } from '@/lib/data'
import { AboutCard } from '../../../../-shared/about/about-card'
import { AddressSetting } from '../../../../-shared/address-setting'
import { DeleteCompetition } from '../../../../-shared/competition-menu'

const shortest = 2

/** Its name, what it is about, its public address and deleting it. */
export function GeneralTab({ competition }: { competition: Competition }) {
  const intl = useIntl()
  return (
    <>
      <NameField competition={competition} />
      <AboutCard
        description={competition.description}
        editable
        testId="championship-settings-about"
        words={{
          title: intl.formatMessage({ id: 'championship.about.title' }),
          help: intl.formatMessage({ id: 'championship.about.help' }),
          placeholder: intl.formatMessage({ id: 'championship.about.placeholder' }),
        }}
        onSave={(description) =>
          setCompetitionDescription({ competitionId: competition.id, description })
        }
      />
      <AddressSetting
        kind="competition"
        ownerId={competition.id}
        slug={competition.slug}
        edit="any"
        unpublished={!isPublished(competition)}
        onSave={(slug) => setCompetitionAddress({ competitionId: competition.id, slug })}
      />
      {competition.groupId === undefined ? null : (
        <Danger competition={competition} groupId={competition.groupId} />
      )}
    </>
  )
}

/**
 * Sent when the box is left or Enter is pressed, never on each key: a name is
 * read whole. Until then the box shows what is typed; after, the stored name,
 * which follows any other device.
 */
function NameField({ competition }: { competition: Competition }) {
  const intl = useIntl()
  const [draft, setDraft] = useState<string>()
  const [tried, setTried] = useState(false)
  const value = draft ?? competition.name
  const short = value.trim().length < shortest

  function commit(): void {
    if (draft === undefined) return
    const name = draft.trim()
    if (name.length < shortest) {
      setTried(true)
      return
    }
    if (name === competition.name) {
      setDraft(undefined)
      return
    }
    void updateCompetition({ competitionId: competition.id, name }).then((saved) => {
      if (saved) setDraft((current) => (current === draft ? undefined : current))
    })
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        commit()
      }}
    >
      <TextField
        label={intl.formatMessage({ id: 'championship.settings.name' })}
        required
        value={value}
        maxLength={60}
        data-testid="championship-settings-name"
        onChange={(event) => {
          setDraft(event.target.value)
          setTried(false)
        }}
        onBlur={commit}
        {...(tried && short
          ? { error: intl.formatMessage({ id: 'championship.settings.name.error' }) }
          : {})}
      />
    </form>
  )
}

/** What cannot be taken back, apart and last, as in a pelada's settings. */
function Danger({ competition, groupId }: { competition: Competition; groupId: GroupId }) {
  const headingId = useId()
  /* The question reads the group's money: only once someone asks it. */
  const [asking, setAsking] = useState<boolean>()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-2 rounded-2xl border border-danger p-4"
      data-testid="championship-settings-danger"
    >
      <h3 id={headingId} className="text-sm font-semibold text-danger uppercase">
        <FormattedMessage id="championship.settings.danger" />
      </h3>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="championship.settings.delete.hint" />
      </p>
      <Button
        variant="danger"
        data-testid={`championship-settings-delete-${competition.id}`}
        onClick={() => {
          setAsking(true)
        }}
      >
        <FormattedMessage id="delete.competition.action" />
      </Button>
      {asking === undefined ? null : (
        <DeleteCompetition
          competition={competition}
          groupId={groupId}
          open={asking}
          onOpenChange={setAsking}
          leave
        />
      )}
    </section>
  )
}
