import { centavos, parseCentavos, splitEvenly, type Centavos, type Session } from '@repo/domain'
import { useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { setSessionCourtCost } from '@/lib/data'

/** Centavos as they are typed back: "30,00". */
function moneyText(amount: number): string {
  return `${String(Math.floor(amount / 100))},${String(amount % 100).padStart(2, '0')}`
}

/** Drawn only while open or closing, so each opening starts from what is stored. */
export function CourtCostSheet(props: ComponentProps<typeof Content>) {
  return (
    <WhileOpen open={props.open}>
      <Content {...props} />
    </WhileOpen>
  )
}

/**
 * What the day's court costs, as the total or as what each one present pays:
 * typing one writes the other. The total is what is stored; a share that does
 * not divide evenly is rounded by the split itself, centavo by centavo.
 * Money: saved with a button, confirmed by the API before the sheet closes.
 */
function Content({
  open,
  onOpenChange,
  session,
  present,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session
  /** How many share it now; with nobody, only the total is asked. */
  present: number
}) {
  const intl = useIntl()
  const [total, setTotal] = useState(session.courtCost > 0 ? moneyText(session.courtCost) : '')
  const [share, setShare] = useState(
    session.courtCost > 0 && present > 0
      ? moneyText(splitEvenly(session.courtCost, present)[0] ?? 0)
      : '',
  )
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)

  /* An empty box is no cost; anything else must read as money, and not below zero. */
  const parsed: Centavos | undefined = total.trim() === '' ? centavos(0) : parseCentavos(total)
  const cost = parsed !== undefined && parsed >= 0 ? parsed : undefined
  const title = intl.formatMessage({ id: 'wrap.split.sheet.title' })

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      actions={
        <FieldHelp label={title} help={intl.formatMessage({ id: 'wrap.split.sheet.help' })} />
      }
      testId="court-cost-sheet"
      footer={
        <Button
          fullWidth
          pending={saving}
          data-testid="court-cost-save"
          onClick={() => {
            setTried(true)
            if (cost === undefined) return
            setSaving(true)
            void setSessionCourtCost({ sessionId: session.id, courtCost: cost }).then((applied) => {
              setSaving(false)
              if (applied) onOpenChange(false)
            })
          }}
        >
          <FormattedMessage id="wrap.split.sheet.save" />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label={intl.formatMessage({ id: 'wrap.split.sheet.total' })}
          inputMode="decimal"
          placeholder="0,00"
          value={total}
          data-testid="court-cost-total"
          onChange={(event) => {
            const typed = event.target.value
            setTotal(typed)
            const next = parseCentavos(typed)
            setShare(
              next !== undefined && next > 0 && present > 0
                ? moneyText(splitEvenly(next, present)[0] ?? 0)
                : '',
            )
          }}
          {...(tried && cost === undefined
            ? { error: intl.formatMessage({ id: 'wrap.split.sheet.error' }) }
            : {})}
        />
        {present > 0 ? (
          <TextField
            label={intl.formatMessage({ id: 'wrap.split.sheet.share' })}
            help={intl.formatMessage({ id: 'wrap.split.sheet.shareHelp' }, { count: present })}
            inputMode="decimal"
            placeholder="0,00"
            value={share}
            data-testid="court-cost-share"
            onChange={(event) => {
              const typed = event.target.value
              setShare(typed)
              const each = parseCentavos(typed)
              setTotal(each !== undefined && each > 0 ? moneyText(each * present) : '')
            }}
          />
        ) : null}
      </div>
    </Sheet>
  )
}
