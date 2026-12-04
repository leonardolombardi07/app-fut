import { Camera as CameraIcon, SwitchCamera, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { Button } from './button'
import { IconButton } from './icon-button'

/*
 * A live camera view with a shutter, for taking a picture without leaving the
 * page: a laptop's webcam, mostly. Phones are better served by their own camera
 * app (an `<input capture>`), which focuses, flashes and frames far better.
 *
 * The front camera is shown mirrored, as people expect to see themselves, and
 * the picture taken is the one they saw. The camera is released as soon as the
 * view goes away or switches to the other one.
 */

type Facing = 'user' | 'environment'

/** Why there is no picture: not yet, refused by the person or the browser, or no camera. */
type State = { kind: 'starting' } | { kind: 'live' } | { kind: 'denied' } | { kind: 'unavailable' }

type CameraProps = {
  onCapture: (picture: ImageBitmap) => void
  labels: {
    capture: string
    switchCamera: string
    starting: string
    denied: string
    unavailable: string
  }
  className?: string
  testId?: string
}

function problemOf(error: unknown): State {
  const name = error instanceof DOMException ? error.name : ''
  return name === 'NotAllowedError' || name === 'SecurityError'
    ? { kind: 'denied' }
    : { kind: 'unavailable' }
}

export function Camera({ onCapture, labels, className, testId }: CameraProps) {
  /*
   * React Compiler cannot yet lower the conditionals inside the effect's
   * try/catch. The camera renders rarely and alone, so it is left as written.
   */
  'use no memo'
  const video = useRef<HTMLVideoElement>(null)
  const [facing, setFacing] = useState<Facing>('user')
  const [state, setState] = useState<State>({ kind: 'starting' })
  /* More than one camera, so switching means something. */
  const [several, setSeveral] = useState(false)
  const [taking, setTaking] = useState(false)

  useEffect(() => {
    let stream: MediaStream | undefined
    let gone = false
    /* Read through a call: the view may go away while the camera opens. */
    function isGone(): boolean {
      return gone
    }
    const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices
    if (media === undefined) {
      setState({ kind: 'unavailable' })
      return undefined
    }
    const devices: MediaDevices = media
    setState({ kind: 'starting' })
    async function start(): Promise<void> {
      try {
        const opened = await devices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        })
        if (isGone()) {
          for (const track of opened.getTracks()) track.stop()
          return
        }
        stream = opened
        const element = video.current
        if (element) {
          element.srcObject = opened
          await element.play().catch(() => undefined)
        }
        setState({ kind: 'live' })
        const found = await devices.enumerateDevices()
        if (!isGone()) setSeveral(found.filter((device) => device.kind === 'videoinput').length > 1)
      } catch (error) {
        if (!isGone()) setState(problemOf(error))
      }
    }
    void start()
    return () => {
      gone = true
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
  }, [facing])

  async function capture(): Promise<void> {
    const element = video.current
    if (!element || element.videoWidth === 0) return
    setTaking(true)
    const canvas = document.createElement('canvas')
    canvas.width = element.videoWidth
    canvas.height = element.videoHeight
    const context = canvas.getContext('2d')
    if (context) {
      if (facing === 'user') {
        context.translate(canvas.width, 0)
        context.scale(-1, 1)
      }
      context.drawImage(element, 0, 0)
      onCapture(await createImageBitmap(canvas))
    }
    setTaking(false)
  }

  const live = state.kind === 'live'
  return (
    <div className={cn('flex w-full flex-col items-center gap-3', className)} data-testid={testId}>
      <div className="relative flex aspect-square w-full max-w-sm items-center justify-center overflow-hidden rounded-2xl bg-stage text-on-stage">
        <video
          ref={video}
          muted
          playsInline
          aria-hidden="true"
          className={cn(
            'size-full object-cover',
            facing === 'user' && '-scale-x-100',
            !live && 'invisible',
          )}
        />
        {live ? null : (
          <p
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
          >
            {state.kind === 'starting' ? null : <VideoOff aria-hidden="true" className="size-8" />}
            {labels[state.kind]}
          </p>
        )}
        {several && live ? (
          <IconButton
            label={labels.switchCamera}
            tone="onStage"
            className="absolute top-2 right-2 bg-stage-raised"
            data-testid="camera-switch"
            onClick={() => {
              setFacing(facing === 'user' ? 'environment' : 'user')
            }}
          >
            <SwitchCamera aria-hidden="true" className="size-5" />
          </IconButton>
        ) : null}
      </div>
      <Button
        disabled={!live}
        pending={taking}
        className="w-full max-w-sm"
        data-testid="camera-capture"
        onClick={() => {
          void capture()
        }}
      >
        <CameraIcon aria-hidden="true" className="size-5" />
        {labels.capture}
      </Button>
    </div>
  )
}
