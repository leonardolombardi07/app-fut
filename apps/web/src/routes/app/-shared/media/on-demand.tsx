import { lazy, Suspense, type ComponentProps } from 'react'
import { lazySheet, WhileOpen } from '@/components/ui/sheet'

/*
 * The viewer and the upload sheet are most of the media code (notes, video
 * controls, the details editor with its Markdown) and are used only once a
 * picture is opened or something is added. A screen's media load them on
 * demand: their code is fetched as a pointer, a finger or focus comes near the
 * media, and they are drawn only while open.
 */

function loadViewer() {
  return import('./media-viewer')
}

const LazyViewer = lazy(() => loadViewer().then((module) => ({ default: module.MediaViewerHost })))

const upload = lazySheet(() => import('./upload-sheet').then((module) => module.UploadSheet))

/** `UploadSheet`, drawn only while open. */
export const UploadSheet = upload.Sheet

function preload(): void {
  void loadViewer()
  upload.preload()
}

/** Spread on the element around the media, to fetch their code on intent. */
export const preloadMediaOnIntent = {
  onPointerEnter: preload,
  onFocus: preload,
  onTouchStart: preload,
}

/** `MediaViewerHost`, drawn only while the address names a media item. */
export function MediaViewerHost({
  open,
  ...props
}: ComponentProps<typeof LazyViewer> & { open: boolean }) {
  return (
    <WhileOpen open={open}>
      {/* The viewer covers the screen: nothing below it moves while it arrives. */}
      <Suspense fallback={null}>
        <LazyViewer {...props} />
      </Suspense>
    </WhileOpen>
  )
}
