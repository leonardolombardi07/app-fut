import { can, type MatchEventId, type MatchId } from '@repo/domain'
import { useState, type ReactNode } from 'react'
import { UploadSheet } from './on-demand'
import { type MediaScope } from './scope'

/** Photos or videos picked with a line of play, handed over once the line has its id. */
export type AttachMedia = (input: {
  files: readonly File[]
  matchId: MatchId
  eventId: MatchEventId
}) => void

type Pending = { files: readonly File[]; matchId: MatchId; eventId: MatchEventId }

const noFiles: readonly File[] = []

/**
 * Media logged with a line: the line is saved first, then the upload sheet
 * opens with the files, its match and that line already chosen (a medium
 * points at its lines, never the reverse: architecture.md, section 24).
 * `onAttach` is undefined for whoever may not add media.
 */
export function useLineMedia(scope: MediaScope): {
  onAttach: AttachMedia | undefined
  sheet: ReactNode
} {
  const [pending, setPending] = useState<Pending>()
  if (!can(scope.standing, 'media.add')) return { onAttach: undefined, sheet: null }
  return {
    onAttach: setPending,
    sheet: (
      <UploadSheet
        open={pending !== undefined}
        onOpenChange={(open) => {
          if (!open) setPending(undefined)
        }}
        scope={scope}
        files={pending?.files ?? noFiles}
        matchId={pending?.matchId}
        {...(pending === undefined ? {} : { lineIds: [pending.eventId] })}
      />
    ),
  }
}
