import { type BoardTeam, type GroupId, type MediaFileId, type TeamSheet } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { type Crop } from '@/components/ui/image-cropper'
import { Sheet } from '@/components/ui/sheet'
import { TeamBadge, teamAbbreviation } from '@/components/ui/team-badge'
import { teamPicture, uploadTeamPicture } from '@/lib/data'
import { PhotoField } from '../photo/photo-field'
import { pictured, type Edit } from './team-actions'
import { useTeamName } from '@/lib/team-label'

/**
 * A team's picture, with the same controls as a player's photo: take, choose,
 * drop or paste one, then frame the square. Saved as soon as it is framed, as
 * one of the group's files set on the team by an edit of teams, like a
 * name. Without one, the team shows its abbreviation on its
 * colours, which the field previews.
 */
export function TeamAvatarField({
  team,
  groupId,
  bare = false,
  onChange,
}: {
  team: TeamSheet
  /** Whose files the picture joins. */
  groupId: GroupId
  /** Leave out the field's name, when what holds it already says it. */
  bare?: boolean
  /** The team with its new picture, or none. */
  onChange: (avatar: MediaFileId | undefined) => void
}) {
  const teamName = useTeamName()
  const [pending, setPending] = useState(false)
  /* What the current picture was cut from, when it was framed here, so adjusting keeps the full picture. */
  const [source, setSource] = useState<{
    avatar: MediaFileId
    picture: ImageBitmap
    crop: Crop
  }>()
  const src = teamPicture(team)
  return (
    <PhotoField
      initials={teamAbbreviation(teamName(team))}
      label={bare ? false : <FormattedMessage id="team.avatar" />}
      fallback={
        <TeamBadge
          colours={team.colours}
          name={teamName(team)}
          size="lg"
          className="size-full rounded-full text-4xl"
        />
      }
      value={
        src === undefined || team.avatar === undefined
          ? undefined
          : {
              src,
              ...(source?.avatar === team.avatar
                ? { source: { picture: source.picture, crop: source.crop } }
                : {}),
            }
      }
      pending={pending}
      testId="team-avatar"
      onChange={({ blob, picture, crop }) => {
        setPending(true)
        void uploadTeamPicture(groupId, blob).then((avatar) => {
          setPending(false)
          if (avatar === undefined) return
          setSource({ avatar, picture, crop })
          onChange(avatar)
        })
      }}
      onRemove={() => {
        onChange(undefined)
      }}
    />
  )
}

/**
 * A board team's picture in a sheet of its own: change it, frame it again or
 * remove it. The column's head and its "..." open the same one.
 */
export function TeamPictureSheet({
  team,
  teams,
  groupId,
  onEdit,
  open,
  onOpenChange,
}: {
  team: BoardTeam
  /** In board order. */
  teams: BoardTeam[]
  groupId: GroupId
  onEdit: (edit: Edit) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'team.avatar' })}
      description={teamName(team)}
    >
      <div className="pb-4">
        <TeamAvatarField
          team={team}
          groupId={groupId}
          bare
          onChange={(avatar) => {
            const edit = pictured(teams, team, avatar)
            if (edit) onEdit(edit)
          }}
        />
      </div>
    </Sheet>
  )
}
