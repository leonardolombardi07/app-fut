import { initials, type GroupColour, type GroupIcon } from '@repo/domain'
import { useEffect, useRef } from 'react'
import { useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { type Crop } from '@/components/ui/image-cropper'
import { cn } from '@/lib/cn'
import { GroupPaint, groupIcons } from '../../../-shared/group-mark'
import { PhotoField } from '../../../-shared/photo/photo-field'

/** The picture chosen for a group that does not exist yet: kept here, uploaded once it does. */
export type PictureDraft = { src: string; blob: Blob; picture: ImageBitmap; crop: Crop }

/**
 * The group's picture while the group is being made, with the same controls
 * as a player's photo. Nothing is uploaded here: a file needs its group first.
 * Without one, the field previews the icon (or initial) on the group's colour.
 */
export function PictureField({
  name,
  icon,
  colour,
  value,
  onChange,
  disabled,
}: {
  name: string
  icon: GroupIcon | null
  colour: GroupColour | null
  value: PictureDraft | undefined
  onChange: (picture: PictureDraft | undefined) => void
  disabled: boolean
}) {
  const intl = useIntl()
  /* The preview's address is this field's to free: on a new picture and on leaving. */
  const shown = useRef<string>(undefined)
  useEffect(() => {
    return function free() {
      if (shown.current !== undefined) URL.revokeObjectURL(shown.current)
    }
  }, [])

  function show(src: string | undefined): void {
    if (shown.current !== undefined) URL.revokeObjectURL(shown.current)
    shown.current = src
  }

  const Icon = icon === null ? undefined : groupIcons[icon]
  const label = intl.formatMessage({ id: 'settings.identity.avatar' })
  return (
    <PhotoField
      initials={initials(name)}
      label={
        <span className="inline-flex items-center gap-1 text-sm">
          {label}
          <FieldHelp
            label={label}
            help={intl.formatMessage({ id: 'settings.identity.avatar.hint' })}
          />
        </span>
      }
      fallback={
        <GroupPaint colour={colour ?? undefined} className="size-full rounded-full">
          <span
            className={cn(
              'flex size-full items-center justify-center rounded-full border border-border font-display text-4xl uppercase',
              colour === null ? 'bg-surface-muted text-text' : 'bg-surface text-text',
            )}
          >
            {Icon === undefined ? name.charAt(0) : <Icon className="size-12" />}
          </span>
        </GroupPaint>
      }
      value={
        value === undefined
          ? undefined
          : { src: value.src, source: { picture: value.picture, crop: value.crop } }
      }
      pending={disabled}
      testId="group-avatar"
      onChange={({ blob, picture, crop }) => {
        const src = URL.createObjectURL(blob)
        show(src)
        onChange({ src, blob, picture, crop })
      }}
      onRemove={() => {
        show(undefined)
        onChange(undefined)
      }}
    />
  )
}
