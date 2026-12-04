import { displayName, fullName, initials, shownPhoto, type Player } from '@repo/domain'
import { type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { photoSrcSet, photoUrl } from '@/lib/data'

type Props = Omit<ComponentProps<typeof Avatar>, 'initials' | 'src' | 'srcSet' | 'zoom'> & {
  player: Pick<Player, 'firstName' | 'lastName' | 'nickname' | 'ageBand' | 'photo'>
  /**
   * The photo opens full screen when clicked. Off only where clicking the
   * avatar already does something: inside a link, a button, a combobox option
   * or a draggable card, where a button of its own would be invalid nesting
   * and would steal that click.
   */
  zoomable?: boolean
}

/** A player's avatar: their photo when they have one (never a minor's), else their initials. */
export function PlayerAvatar({ player, zoomable = true, ...props }: Props) {
  const intl = useIntl()
  const photo = shownPhoto(player)
  const name = displayName(player)
  return (
    <Avatar
      initials={initials(fullName(player))}
      src={photo === undefined ? undefined : photoUrl(photo)}
      srcSet={photo === undefined ? undefined : photoSrcSet(photo)}
      zoom={
        zoomable
          ? {
              open: intl.formatMessage({ id: 'photo.zoom.open' }, { name }),
              title: intl.formatMessage({ id: 'photo.zoom.title' }, { name }),
              close: intl.formatMessage({ id: 'common.close' }),
            }
          : undefined
      }
      {...props}
    />
  )
}
