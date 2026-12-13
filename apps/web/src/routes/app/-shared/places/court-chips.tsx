import { Court, type CourtId, type Venue } from '@repo/domain'
import { useId, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { setCourt, useVenuePage } from '@/lib/data'
import { CourtFields, nextCourt } from './courts-editor'

/*
 * Who may add a court, and the sheet that adds one from inside another form
 * (`CourtSelect`, `CourtsSelect`): whoever may edit the venue puts a missing
 * court in right there.
 */

/** The domain's rule, answered by the API that checks it (`venuePage`). */
export function useMayEditVenue(venue: Pick<Venue, 'id'>): boolean {
  return useVenuePage(venue.id).editable
}

/** Drawn only while open or closing: closed, it costs the form nothing. */
export function NewCourtSheet(props: ComponentProps<typeof NewCourtSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <NewCourtSheetContent {...props} />
    </WhileOpen>
  )
}

/** One more court at a venue: sent once, as a form. */
function NewCourtSheetContent({
  open,
  onOpenChange,
  venue,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  venue: Venue
  onCreated: (courtId: CourtId) => void
}) {
  const intl = useIntl()
  const formId = useId()
  const [court, setCourtDraft] = useState<Court>(() =>
    nextCourt(
      intl.formatMessage({ id: 'places.court.new.nameDefault' }, { n: venue.courts.length + 1 }),
      venue.courts.at(-1),
    ),
  )
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)
  const parsed = Court.safeParse({ ...court, name: court.name.trim() })

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'places.court.new.title' }, { venue: venue.name })}
      testId="new-court-sheet"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          data-testid="new-court-submit"
        >
          <FormattedMessage id="places.court.new.submit" />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="@container flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          /* Opened from inside another form, a submit bubbles up the React tree to it too. */
          event.stopPropagation()
          if (!parsed.success) {
            setShowError(true)
            return
          }
          setSending(true)
          void setCourt({ venueId: venue.id, court: parsed.data }).then((applied) => {
            setSending(false)
            if (applied) onCreated(parsed.data.id)
          })
        }}
      >
        <CourtFields
          court={court}
          live={false}
          error={
            showError && !parsed.success
              ? intl.formatMessage({ id: 'venue.new.required' })
              : undefined
          }
          onChange={setCourtDraft}
        />
      </form>
    </Sheet>
  )
}
