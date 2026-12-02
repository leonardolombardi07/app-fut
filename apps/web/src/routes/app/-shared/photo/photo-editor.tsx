import { photoPixels } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Camera } from '@/components/ui/camera'
import { useOpenKey } from '@/components/ui/drawer'
import { ImageCropper, cropToBlob, initialCrop, type Crop } from '@/components/ui/image-cropper'
import { Sheet, SheetFooter } from '@/components/ui/sheet'

/** Where the editor starts: the live camera, or a picture already chosen (and maybe its last crop). */
export type EditorStart =
  { kind: 'camera' } | { kind: 'picture'; picture: ImageBitmap; crop?: Crop }

/** What the editor made: the standard square, and what it was cut from, to adjust it again. */
export type EditedPhoto = { blob: Blob; picture: ImageBitmap; crop: Crop }

type Props = {
  /** Absent: closed. */
  start: EditorStart | undefined
  onClose: () => void
  onDone: (photo: EditedPhoto) => void
}

/**
 * Taking or framing a photo, in a sheet over whatever asked for it: a bottom
 * sheet on a phone, a dialog from tablet width. From the camera it goes on to
 * framing; "another" goes back to the camera.
 */
export function PhotoEditor(props: Props) {
  const key = useOpenKey(props.start !== undefined)
  return <PhotoEditorSheet key={key} {...props} />
}

type Step =
  { kind: 'camera' } | { kind: 'crop'; picture: ImageBitmap; crop: Crop; fromCamera: boolean }

function stepOf(start: EditorStart | undefined): Step {
  if (start === undefined || start.kind === 'camera') return { kind: 'camera' }
  return {
    kind: 'crop',
    picture: start.picture,
    crop: start.crop ?? initialCrop,
    fromCamera: false,
  }
}

function PhotoEditorSheet({ start, onClose, onDone }: Props) {
  const intl = useIntl()
  const [step, setStep] = useState<Step>(() => stepOf(start))
  const [saving, setSaving] = useState(false)

  async function finish(picture: ImageBitmap, crop: Crop): Promise<void> {
    setSaving(true)
    const blob = await cropToBlob(picture, crop, photoPixels)
    setSaving(false)
    if (blob === undefined) return
    onDone({ blob, picture, crop })
  }

  return (
    <Sheet
      open={start !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({
        id: step.kind === 'camera' ? 'photo.editor.cameraTitle' : 'photo.editor.cropTitle',
      })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="photo-editor"
    >
      {step.kind === 'camera' ? (
        <Camera
          testId="photo-camera"
          labels={{
            capture: intl.formatMessage({ id: 'photo.camera.capture' }),
            switchCamera: intl.formatMessage({ id: 'photo.camera.switch' }),
            starting: intl.formatMessage({ id: 'photo.camera.starting' }),
            denied: intl.formatMessage({ id: 'photo.camera.denied' }),
            unavailable: intl.formatMessage({ id: 'photo.camera.unavailable' }),
          }}
          onCapture={(picture) => {
            setStep({ kind: 'crop', picture, crop: initialCrop, fromCamera: true })
          }}
        />
      ) : (
        <>
          <ImageCropper
            image={step.picture}
            crop={step.crop}
            testId="photo-cropper"
            labels={{
              area: intl.formatMessage({ id: 'photo.crop.area' }),
              hint: intl.formatMessage({ id: 'photo.crop.hint' }),
              zoom: intl.formatMessage({ id: 'photo.crop.zoom' }),
              zoomIn: intl.formatMessage({ id: 'photo.crop.zoomIn' }),
              zoomOut: intl.formatMessage({ id: 'photo.crop.zoomOut' }),
              rotateLeft: intl.formatMessage({ id: 'photo.crop.rotateLeft' }),
              rotateRight: intl.formatMessage({ id: 'photo.crop.rotateRight' }),
            }}
            onCropChange={(crop) => {
              setStep({ ...step, crop })
            }}
          />
          <SheetFooter>
            {/* The main action last on a phone, nearest the thumb; side by side from tablet width. */}
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button
                className="sm:flex-1"
                pending={saving}
                data-testid="photo-use"
                onClick={() => {
                  void finish(step.picture, step.crop)
                }}
              >
                <FormattedMessage id="photo.editor.use" />
              </Button>
              <Button
                variant="secondary"
                className="sm:flex-1"
                disabled={saving}
                data-testid="photo-back"
                onClick={() => {
                  if (step.fromCamera) setStep({ kind: 'camera' })
                  else onClose()
                }}
              >
                <FormattedMessage id={step.fromCamera ? 'photo.editor.retake' : 'common.cancel'} />
              </Button>
            </div>
          </SheetFooter>
        </>
      )}
    </Sheet>
  )
}
