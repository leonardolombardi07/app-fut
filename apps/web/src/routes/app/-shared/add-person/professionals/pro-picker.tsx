import { Attributes, Position, initials, overallOf } from '@repo/domain'
import { Copy } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
/* Written by `apps/web/scripts/professionals.ts`; this module loads only when the choice opens. */
import rows from './professionals.json'

/**
 * One professional of the sample. Only a name, positions and attributes come
 * from the source; `avatarUrl` and anything else are for the user to add by
 * hand, and are kept as they are.
 */
export const Professional = z.looseObject({
  name: z.string().trim().min(1),
  position: Position,
  otherPositions: z.array(Position).optional(),
  attributes: Attributes,
  /* Any address or path the user puts there by hand. */
  avatarUrl: z.string().trim().min(1).optional(),
})
export type Professional = z.infer<typeof Professional>

/* Parsed and ranked once, when this module first loads: best first at their own position. */
const professionals: readonly { pro: Professional; overall: ReturnType<typeof overallOf> }[] = z
  .array(Professional)
  .parse(rows)
  .map((pro) => ({ pro, overall: overallOf(pro.attributes, pro.position) }))
  .sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0))

/**
 * The sample, chosen the way a group player is: an autocomplete (the name or
 * the position finds them), then one button that copies them at once.
 */
export function ProPicker({
  label,
  help,
  onCopyAll,
}: {
  label: string
  help: string
  onCopyAll: (pro: Professional) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [name, setName] = useState<string>()
  const chosen = professionals.find(({ pro }) => pro.name === name)?.pro

  return (
    <>
      <Combobox
        label={label}
        help={help}
        placeholder={intl.formatMessage({ id: 'create.player.from.pro.placeholder' })}
        value={name}
        data-testid="person-pro"
        options={professionals.map(({ pro, overall }) => ({
          value: pro.name,
          label: pro.name,
          media: <Avatar initials={initials(pro.name)} src={pro.avatarUrl} size="sm" />,
          detail: [
            intl.formatMessage({ id: `position.short.${pro.position}` }),
            format.score(overall),
          ].join(dot),
        }))}
        onValueChange={setName}
      />
      {chosen === undefined ? null : (
        <Button
          variant="secondary"
          className="max-w-full self-start py-2 text-left whitespace-normal"
          data-testid="person-pro-copy-all"
          onClick={() => {
            onCopyAll(chosen)
          }}
        >
          <Copy aria-hidden="true" className="size-4" />
          <FormattedMessage id="create.player.from.all" values={{ name: chosen.name }} />
        </Button>
      )}
    </>
  )
}
