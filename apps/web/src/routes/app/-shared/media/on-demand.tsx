import { type Media } from '@repo/domain'
import { Suspense, useState } from 'react'
import { lazySheet, WhileOpen } from '@/components/ui/sheet'
import { onDemand } from '@/lib/on-demand'
import { type Preferences } from './media-viewer'
import { type MediaScope } from './scope'

/*
 * The viewer and the upload sheet are most of the media code (notes, video
 * controls, the details editor with its Markdown) and are used only once a
 * picture is opened or something is added. A screen's media load them on
 * demand: their code is fetched as a pointer, a finger or focus comes near the
 * media, and they are drawn only while open.
 */

const viewer = onDemand(() => import('./media-viewer').then((module) => module.MediaViewerHost))
const LazyViewer = viewer.Component

const upload = lazySheet(() => import('./upload-sheet').then((module) => module.UploadSheet))

/** `UploadSheet`, drawn only while open. */
export const UploadSheet = upload.Sheet

function preload(): void {
  viewer.preload()
  upload.preload()
}

/** Spread on the element around the media, to fetch their code on intent. */
export const preloadMediaOnIntent = {
  onPointerEnter: preload,
  onFocus: preload,
  onTouchStart: preload,
}

/** How the viewer first opens; then as it was last left, for as long as the screen is open. */
const firstPreferences: Preferences = {
  panel: 'details',
  showNotes: true,
  annotating: false,
  muted: false,
  rate: '1',
}

/** `MediaViewerHost`, drawn only while the address names a media item. */
export function MediaViewerHost({
  open,
  media,
  scope,
}: {
  open: boolean
  media: readonly Media[]
  scope: MediaScope
}) {
  const [preferences, setPreferences] = useState(firstPreferences)
  return (
    <WhileOpen open={open}>
      {/* The viewer covers the screen: nothing below it moves while it arrives. */}
      <Suspense fallback={null}>
        <LazyViewer
          media={media}
          scope={scope}
          preferences={preferences}
          onPreferencesChange={(change) => {
            setPreferences((previous) => ({ ...previous, ...change }))
          }}
        />
      </Suspense>
    </WhileOpen>
  )
}
