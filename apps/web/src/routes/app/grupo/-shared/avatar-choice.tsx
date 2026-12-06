import { type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/cn'

/** What stands for the group: a picture of its own, or one of the icons (or its initial). */
export type AvatarKind = 'image' | 'icon'

/**
 * The group's avatar as one choice: an image or an icon, never both. The
 * switch only shows one of the two controls (the other is kept, hidden); what is saved changes when a
 * picture is set or an icon picked there, and each replaces the other.
 */
export function AvatarChoice({
  kind,
  onKindChange,
  image,
  icon,
}: {
  kind: AvatarKind
  onKindChange: (kind: AvatarKind) => void
  /** The picture's field, named by the switch above it. */
  image: ReactNode
  /** The icon's picker, named by the switch above it. */
  icon: ReactNode
}) {
  const intl = useIntl()
  return (
    <div className="flex min-w-0 flex-col gap-4" data-testid="group-avatar-choice">
      <div className="sm:w-72">
        <Segmented
          label={intl.formatMessage({ id: 'settings.identity.avatar' })}
          help={intl.formatMessage({ id: 'settings.identity.avatar.hint' })}
          showLabel
          value={kind}
          onValueChange={onKindChange}
          options={[
            { value: 'image', label: intl.formatMessage({ id: 'settings.identity.avatar.image' }) },
            { value: 'icon', label: intl.formatMessage({ id: 'settings.identity.icon' }) },
          ]}
        />
      </div>
      {/* Both stay mounted: a picture being framed, or its preview, survives a look at the icons. */}
      <div className={cn(kind !== 'image' && 'hidden')}>{image}</div>
      <div className={cn(kind !== 'icon' && 'hidden')}>{icon}</div>
    </div>
  )
}
