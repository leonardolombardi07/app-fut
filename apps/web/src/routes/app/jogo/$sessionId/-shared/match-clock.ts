import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

/*
 * The match clock. How long a match lasts is a preference of the device that
 * runs the board, not shared data: the log records what happened, not the plan.
 */

export const matchLengths = ['7', '10', '15', 'free'] as const
export type MatchLength = (typeof matchLengths)[number]

const storageKey = 'ui:match-length'
const changeEvent = 'ui:match-length-change'

function read(): MatchLength {
  const stored = window.localStorage.getItem(storageKey)
  return matchLengths.find((length) => length === stored) ?? '10'
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  return function unsubscribe() {
    window.removeEventListener(changeEvent, onChange)
  }
}

export function setMatchLength(length: MatchLength): void {
  window.localStorage.setItem(storageKey, length)
  window.dispatchEvent(new Event(changeEvent))
}

export function useMatchLength(): MatchLength {
  return useSyncExternalStore(subscribe, read, () => '10' as const)
}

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
  const total = length === 'free' ? undefined : Number(length) * 60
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
