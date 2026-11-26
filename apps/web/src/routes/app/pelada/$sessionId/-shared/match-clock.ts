import { type MatchLength } from '@repo/domain'
import { useEffect, useRef, useState } from 'react'

/*
 * The match clock. How long a match lasts is a setting of the session; the
 * clock itself only derives from when the match started.
 */

function format(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

/** The end-of-time horn: a short, loud tone made in the browser, so there is no file to load. */
function soundHorn(): void {
  try {
    const context = new AudioContext()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sawtooth'
    oscillator.frequency.value = 220
    gain.gain.setValueAtTime(0.4, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 1.4)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 1.4)
  } catch {
    /* No audio on this device: the screen and the vibration still say time is up. */
  }
  if (typeof navigator.vibrate === 'function') navigator.vibrate([400, 150, 400])
}

export type MatchClock = {
  /** "07:42": time left when the match has a length, time played when it is free. */
  label: string
  /** The planned length has run out. The match goes on until someone ends it. */
  over: boolean
}

/** Ticks once a second. Sounds the horn at the moment the planned time runs out. */
export function useMatchClock(startedAt: string | undefined, length: MatchLength): MatchClock {
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return function stop() {
      window.clearInterval(timer)
    }
  }, [])

  const elapsed =
    startedAt === undefined
      ? 0
      : Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000))
  const total = length === null ? undefined : length * 60
  const over = total !== undefined && elapsed >= total

  /* Only the change from "running" to "over" sounds the horn, not a reload after it. */
  const wasOver = useRef(over)
  useEffect(() => {
    if (over && !wasOver.current) soundHorn()
    wasOver.current = over
  }, [over])

  return {
    label: format(total === undefined ? elapsed : Math.max(0, total - elapsed)),
    over,
  }
}
