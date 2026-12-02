import { fullName, initials, mayHavePhoto, type PhotoId, type Player } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { type Crop } from '@/components/ui/image-cropper'
import { photoUrl, setPlayerPhoto, updatePlayerDetails } from '@/lib/data'
import { PhotoField } from './photo-field'

/**
 * An existing player's photo, saved as soon as it is framed, like every other
 * detail, and undoable. A minor has none: the field says so instead.
 */
export function PlayerPhotoField({ player }: { player: Player }) {
  const [pending, setPending] = useState(false)
  /* What the current photo was cut from, when it was framed here, so adjusting keeps the full picture. */
  const [source, setSource] = useState<{
    photo: PhotoId
    picture: ImageBitmap
    crop: Crop
  }>()

  if (!mayHavePhoto(player)) {
    return (
      <p className="text-sm text-text-muted" data-testid="details-photo-minor">
        <FormattedMessage id="photo.field.minor" />
      </p>
    )
  }

  const photo = player.photo
  return (
    <PhotoField
      initials={initials(fullName(player))}
      value={
        photo === undefined
          ? undefined
          : {
              src: photoUrl(photo),
              ...(source?.photo === photo
                ? { source: { picture: source.picture, crop: source.crop } }
                : {}),
            }
      }
      pending={pending}
      testId="details-photo"
      onChange={({ blob, picture, crop }) => {
        setPending(true)
        void setPlayerPhoto({ playerId: player.id, photo: blob }).then((saved) => {
          setPending(false)
          if (saved !== undefined) setSource({ photo: saved, picture, crop })
        })
      }}
      onRemove={() => {
        void updatePlayerDetails({ playerId: player.id, photo: null })
      }}
    />
  )
}
