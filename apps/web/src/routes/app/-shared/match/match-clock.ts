import { Instant, clockOf, type MatchEvent, type MatchLength } from '@repo/domain'
import { useEffect, useRef, useState } from 'react'

/*
 * The match clock. How long a match lasts is a setting of the pelada or the
 * championship; the clock itself only derives from when the match started
 * and from the stops in its log.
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
  /** Stopped by someone: it does not run until someone starts it again. */
  paused: boolean
}

/**
 * Ticks once a second, stopped time left out (`clockOf`). Sounds the horn at
 * the moment the planned time runs out, unless `silent` (a second screen of
 * the same match: the pitch's own sounds it).
 */
export function useMatchClock(
  from: Instant | undefined,
  length: MatchLength,
  events: readonly MatchEvent[],
  { silent = false }: { silent?: boolean } = {},
): MatchClock {
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return function stop() {
      window.clearInterval(timer)
    }
  }, [])

  const state =
    from === undefined
      ? { runMs: 0, paused: false }
      : clockOf(events, from, Instant.parse(new Date(nowMs).toISOString()))
  const elapsed = Math.floor(state.runMs / 1000)
  const total = length === null ? undefined : length * 60
  const over = total !== undefined && elapsed >= total

  /* Only the change from "running" to "over" sounds the horn, not a reload after it. */
  const wasOver = useRef(over)
  useEffect(() => {
    if (over && !wasOver.current && !silent) soundHorn()
    wasOver.current = over
  }, [over, silent])

  return {
    label: format(total === undefined ? elapsed : Math.max(0, total - elapsed)),
    over,
    paused: state.paused,
  }
}
