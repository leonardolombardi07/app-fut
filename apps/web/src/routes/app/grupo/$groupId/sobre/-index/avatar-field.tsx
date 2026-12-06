import { initials, type Group, type MediaFileId } from '@repo/domain'
import { useState } from 'react'
import { type Crop } from '@/components/ui/image-cropper'
import { cn } from '@/lib/cn'
import { groupPicture, setGroupIdentity, uploadGroupPicture } from '@/lib/data'
import { GroupPaint, groupIcons } from '../../../../-shared/group-mark'
import { PhotoField } from '../../../../-shared/photo/photo-field'

/**
 * The group's picture, with the same controls as a player's photo: take,
 * choose, drop or paste one, then frame the square. Kept as one of the group's
 * files and set at once, like its icon. Without one, the field
 * previews the icon (or initial) on the group's colour, as the tile shows it.
 */
export function AvatarField({ group }: { group: Group }) {
  const [pending, setPending] = useState(false)
  /* What the current picture was cut from, when it was framed here, so adjusting keeps the full picture. */
  const [source, setSource] = useState<{
    avatar: MediaFileId
    picture: ImageBitmap
    crop: Crop
  }>()
  const src = groupPicture(group)
  const Icon = group.icon === undefined ? undefined : groupIcons[group.icon]
  return (
    <PhotoField
      initials={initials(group.name)}
      /* Named by the avatar's switch above it. */
      label={false}
      fallback={
        <GroupPaint colour={group.colour} className="size-full rounded-full">
          <span
            className={cn(
              'flex size-full items-center justify-center rounded-full border border-border font-display text-4xl uppercase',
              group.colour === undefined ? 'bg-surface-muted text-text' : 'bg-surface text-text',
            )}
          >
            {Icon === undefined ? group.name.charAt(0) : <Icon className="size-12" />}
          </span>
        </GroupPaint>
      }
      value={
        src === undefined || group.avatar === undefined
          ? undefined
          : {
              src,
              ...(source?.avatar === group.avatar
                ? { source: { picture: source.picture, crop: source.crop } }
                : {}),
            }
      }
      pending={pending}
      testId="group-avatar"
      onChange={({ blob, picture, crop }) => {
        setPending(true)
        void uploadGroupPicture(group.id, blob).then(async (avatar) => {
          if (avatar !== undefined) {
            setSource({ avatar, picture, crop })
            /* A picture replaces the icon: the group is one or the other. */
            await setGroupIdentity({ groupId: group.id, avatar, icon: null })
          }
          setPending(false)
        })
      }}
      onRemove={() => {
        void setGroupIdentity({ groupId: group.id, avatar: null })
      }}
    />
  )
}
