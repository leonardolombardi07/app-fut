import { can, type MatchEventId, type MatchId } from '@repo/domain'
import { useState, type ReactNode } from 'react'
import { UploadSheet } from './on-demand'
import { type MediaScope } from './scope'

/** Handed over once the line has its id. */
export type AttachMedia = (input: {
  files: readonly File[]
  matchId: MatchId
  eventId: MatchEventId
}) => void

type Pending = { files: readonly File[]; matchId: MatchId; eventId: MatchEventId }

const noFiles: readonly File[] = []

/**
 * The line is saved first, then the upload sheet opens with it chosen (the
 * media points at its lines, never the reverse: architecture.md 24).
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
