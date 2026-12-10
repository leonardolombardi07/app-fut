import { displayName, fullName, initials, shownPhoto, type Player } from '@repo/domain'
import { type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { photoSrcSet, photoUrl, useToday } from '@/lib/data'

type Props = Omit<ComponentProps<typeof Avatar>, 'initials' | 'src' | 'srcSet' | 'zoom'> & {
  player: Pick<Player, 'firstName' | 'lastName' | 'nickname' | 'ageBand' | 'adultFrom' | 'photo'>
  /**
   * Off only where clicking the avatar already does something (a link, a
   * button, a combobox option, a draggable card): a button of its own would be
   * invalid nesting and would steal that click.
   */
  zoomable?: boolean
}

/** Never a minor's photo. */
export function PlayerAvatar({ player, zoomable = true, ...props }: Props) {
  const intl = useIntl()
  const photo = shownPhoto(player, useToday())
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
