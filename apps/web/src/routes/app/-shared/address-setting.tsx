import { maxSlugLength, normalSlug, slugProblem, Slug, type SlugProblem } from '@repo/domain'
import { Check, Copy, Info } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { useAddressFree } from '@/lib/data'
import { absoluteUrl } from '@/lib/share'

/*
 * A championship's or a pelada's address to share: the link as it is, a
 * button to copy it, and for whoever edits the settings a sheet to choose its
 * own address. Saving is confirmed first: the address is checked against
 * every other one, and the one it leaves stays its own and leads to it.
 */

type Kind = 'competition' | 'session'

/** `/c/` for a championship, `/p/` for a pelada. */
function prefixOf(kind: Kind): string {
  return kind === 'competition' ? '/c/' : '/p/'
}

/** The site as people see it in a link, with no scheme. */
function siteOrigin(): string {
  return window.location.host
}

/**
 * An address made from a name, to offer before one is typed: "Copa do Aterro"
 * is `copa-do-aterro`. Only its shape is promised; whether it is free is asked.
 */
export function slugFrom(name: string): string {
  return typedSlug(name)
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .slice(0, maxSlugLength)
    .replace(/^-|-$/g, '')
}

/** What a person types, made into an address as they type: lowercase, spaces as hyphens. */
export function typedSlug(typed: string): string {
  return normalSlug(typed)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_]+/g, '-')
}

export function AddressSetting({
  kind,
  ownerId,
  slug,
  edit,
  unpublished = false,
  onSave,
}: {
  kind: Kind
  /** The championship's or pelada's id: its address for ever. */
  ownerId: string
  slug: string | undefined
  /** `remove`: only taking the address away, as for a pelada called off. */
  edit: 'any' | 'remove'
  /**
   * A group's championship with no address yet: no page outside the group, so
   * no link to copy, and giving it one is publishing it.
   */
  unpublished?: boolean
  onSave: (slug: Slug | null) => Promise<boolean>
}) {
  const intl = useIntl()
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const path = `${prefixOf(kind)}${slug ?? ownerId}`
  const label = intl.formatMessage({ id: `address.${kind}.label` })
  return (
    <div className="@container flex flex-col gap-2" data-testid="address-setting">
      <div className="flex items-center gap-1">
        <span className="text-sm font-semibold">{label}</span>
        <FieldHelp label={label} help={intl.formatMessage({ id: `address.${kind}.help` })} />
      </div>
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-border py-1 pr-1 pl-3">
        {/* The address's own part first: the site's is the same everywhere and goes when room is short. */}
        {unpublished ? (
          <span
            className="min-w-0 flex-1 text-sm text-text-muted"
            data-testid="address-unpublished"
          >
            <FormattedMessage id="address.unpublished" />
          </span>
        ) : (
          <>
            <span className="flex min-w-0 flex-1 font-mono text-sm" data-testid="address-current">
              <span className="hidden shrink-0 text-text-muted @lg:inline">{siteOrigin()}</span>
              <span className="truncate">{path}</span>
            </span>
            <CopyButton path={path} />
          </>
        )}
        {edit === 'remove' ? (
          slug === undefined ? null : (
            <Button
              variant="secondary"
              size="sm"
              pending={removing}
              data-testid="address-remove"
              onClick={() => {
                setRemoving(true)
                void onSave(null).then(() => {
                  setRemoving(false)
                })
              }}
            >
              <FormattedMessage id="address.remove" />
            </Button>
          )
        ) : (
          <Button
            variant="secondary"
            size="sm"
            data-testid="address-edit"
            onClick={() => {
              setEditing(true)
            }}
          >
            <FormattedMessage
              id={
                unpublished
                  ? 'address.publish'
                  : slug === undefined
                    ? 'address.choose'
                    : 'address.change'
              }
            />
          </Button>
        )}
      </div>
      <WhileOpen open={editing}>
        <AddressSheet
          kind={kind}
          ownerId={ownerId}
          slug={slug}
          open={editing}
          onOpenChange={setEditing}
          onSave={onSave}
        />
      </WhileOpen>
    </div>
  )
}

/**
 * The group's fixed link to its pelada of the moment (`/app/grupo/{id}/pelada`),
 * for any member to copy: nothing to choose, and it leads only the group's
 * people anywhere.
 */
export function GroupPeladaLink({ groupId }: { groupId: string }) {
  const intl = useIntl()
  const path = `/app/grupo/${groupId}/pelada`
  const label = intl.formatMessage({ id: 'address.group.label' })
  return (
    <div className="@container flex flex-col gap-2" data-testid="group-pelada-link">
      <div className="flex items-center gap-1">
        <span className="text-sm font-semibold">{label}</span>
        <FieldHelp label={label} help={intl.formatMessage({ id: 'address.group.help' })} />
      </div>
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-border py-1 pr-1 pl-3">
        <span className="flex min-w-0 flex-1 font-mono text-sm">
          <span className="hidden shrink-0 text-text-muted @lg:inline">{siteOrigin()}</span>
          {/* Whole, on two lines if need be: a group's id is long, and the end says where it leads. */}
          <span className="min-w-0 break-all">{path}</span>
        </span>
        <CopyButton path={path} />
      </div>
    </div>
  )
}

function CopyButton({ path }: { path: string }) {
  const intl = useIntl()
  const [copied, setCopied] = useState(false)
  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: copied ? 'address.copied' : 'address.copy' })}
        data-testid="address-copy"
        onClick={() => {
          void navigator.clipboard.writeText(absoluteUrl(path)).then(() => {
            setCopied(true)
            setTimeout(() => {
              setCopied(false)
            }, 2000)
          })
        }}
      >
        {copied ? (
          <Check aria-hidden className="size-5" />
        ) : (
          <Copy aria-hidden className="size-5" />
        )}
      </IconButton>
      <span className="sr-only" aria-live="polite">
        {copied ? intl.formatMessage({ id: 'address.copied' }) : ''}
      </span>
    </>
  )
}

/** How long typing must pause before the server is asked about an address. */
const settleMs = 300

/** The value once it has stayed the same for a moment; `undefined` at once. */
function useSettled(value: string | undefined): string | undefined {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (value === undefined) return
    const timer = setTimeout(() => {
      setSettled(value)
    }, settleMs)
    return () => {
      clearTimeout(timer)
    }
  }, [value])
  return value === undefined ? undefined : settled
}

/**
 * Whether a typed address may be `ownerId`'s: its shape is checked here, and
 * whether another championship or pelada has it, by the server once typing
 * pauses. `ready` is what saving would send: a valid address the server
 * called free; when it could not be asked, saving asks, and is refused if it
 * is taken. Empty: nothing is asked.
 */
export function useAddressCheck(
  typed: string,
  ownerId: string,
): { problem: SlugProblem | undefined; ready: Slug | undefined; checking: boolean } {
  const shapeProblem = typed === '' ? undefined : slugProblem(typed)
  const asked = useSettled(typed !== '' && shapeProblem === undefined ? typed : undefined)
  const free = useAddressFree(asked === undefined ? undefined : { address: asked, owner: ownerId })
  const answered = free.current && asked === typed ? free.answer : undefined
  const problem = shapeProblem ?? (answered?.free === false ? answered.problem : undefined)
  const parsed = Slug.safeParse(typed)
  const checked = answered?.free === true || (free.failed && asked === typed)
  const ready =
    typed !== '' && shapeProblem === undefined && checked && parsed.success
      ? parsed.data
      : undefined
  return {
    problem,
    ready,
    checking: typed !== '' && problem === undefined && ready === undefined,
  }
}

export function problemText(problem: SlugProblem): `address.problem.${SlugProblem}` {
  return `address.problem.${problem}`
}

function AddressSheet({
  kind,
  ownerId,
  slug,
  open,
  onOpenChange,
  onSave,
}: {
  kind: Kind
  ownerId: string
  slug: string | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (slug: Slug | null) => Promise<boolean>
}) {
  const intl = useIntl()
  const [draft, setDraft] = useState(slug ?? '')
  const [saving, setSaving] = useState<'save' | 'remove' | undefined>(undefined)
  const changed = draft !== (slug ?? '')
  const { problem, ready } = useAddressCheck(changed ? draft : '', ownerId)
  const prefix = absoluteUrl(prefixOf(kind))

  function run(next: Slug | null, which: 'save' | 'remove'): void {
    setSaving(which)
    void onSave(next).then((saved) => {
      setSaving(undefined)
      if (saved) onOpenChange(false)
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: `address.${kind}.title` })}
      testId="address-sheet"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {slug === undefined ? null : (
            <Button
              variant="ghost"
              pending={saving === 'remove'}
              disabled={saving !== undefined}
              data-testid="address-remove"
              onClick={() => {
                run(null, 'remove')
              }}
            >
              <FormattedMessage id="address.remove" />
            </Button>
          )}
          <Button
            pending={saving === 'save'}
            disabled={ready === undefined || saving !== undefined}
            data-testid="address-save"
            onClick={() => {
              if (ready !== undefined) run(ready, 'save')
            }}
          >
            <FormattedMessage id="address.save" />
          </Button>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (ready !== undefined && saving === undefined) run(ready, 'save')
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'address.field' })}
          help={intl.formatMessage({ id: 'address.field.help' })}
          value={draft}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          inputMode="url"
          maxLength={40}
          data-testid="address-input"
          {...(problem === undefined
            ? {
                hint: `${prefix}${draft === '' ? intl.formatMessage({ id: 'address.field.placeholder' }) : draft}`,
              }
            : { error: intl.formatMessage({ id: problemText(problem) }) })}
          onChange={(event) => {
            setDraft(typedSlug(event.target.value))
          }}
        />
        {slug === undefined ? null : (
          <p
            className="flex gap-2 rounded-xl border border-border p-3 text-sm"
            data-testid="address-old-kept"
          >
            <Info aria-hidden className="size-5 shrink-0 text-text-muted" />
            <span>
              <FormattedMessage
                id={`address.oldKept.${kind}`}
                values={{
                  old: absoluteUrl(`${prefixOf(kind)}${slug}`),
                  id: absoluteUrl(`${prefixOf(kind)}${ownerId}`),
                }}
              />
            </span>
          </p>
        )}
      </form>
    </Sheet>
  )
}
