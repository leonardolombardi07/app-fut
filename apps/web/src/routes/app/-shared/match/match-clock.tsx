import { clockOf, type Instant, type MatchEvent, type MatchLength } from '@repo/domain'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNow } from '@/lib/data'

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
  label: ReactNode
  /** The planned length has run out. The match goes on until someone ends it. */
  over: boolean
  /** Stopped by someone: it does not run until someone starts it again. */
  paused: boolean
}

function stateAt(from: Instant | undefined, events: readonly MatchEvent[], at: Instant) {
  return from === undefined ? { runMs: 0, paused: false } : clockOf(events, from, at)
}

/**
 * The digits, the only part that changes every second: this alone re-renders
 * once a second, and only while the clock runs and still has time to show.
 */
function Digits({
  from,
  total,
  events,
  over,
}: {
  from: Instant | undefined
  total: number | undefined
  events: readonly MatchEvent[]
  /** Passed so the digits read 00:00 the moment time runs out. */
  over: boolean
}) {
  const [, setTicks] = useState(0)
  const state = stateAt(from, events, useNow())
  const ticking = from !== undefined && !state.paused && !(over && total !== undefined)
  useEffect(() => {
    if (!ticking) return
    const timer = window.setInterval(() => {
      setTicks((ticks) => ticks + 1)
    }, 1000)
    return function stop() {
      window.clearInterval(timer)
    }
  }, [ticking])
  const elapsed = Math.floor(state.runMs / 1000)
  return format(total === undefined ? elapsed : Math.max(0, total - elapsed))
}

/**
 * Stopped time left out (`clockOf`). The screen using it re-renders only when
 * the clock stops, starts or runs out; the `label` ticks once a second on its
 * own. Sounds the horn at the moment the planned time runs out, unless
 * `silent` (a second screen of the same match: the pitch's own sounds it).
 */
export function useMatchClock(
  from: Instant | undefined,
  length: MatchLength,
  events: readonly MatchEvent[],
  { silent = false }: { silent?: boolean } = {},
): MatchClock {
  const state = stateAt(from, events, useNow())
  const total = length === null ? undefined : length * 60
  const leftMs = total === undefined ? undefined : total * 1000 - state.runMs
  const over = leftMs !== undefined && leftMs <= 0

  /* Wakes once, when the planned time runs out, instead of every second. */
  const [, setWakes] = useState(0)
  const wakeIn =
    from !== undefined && !state.paused && leftMs !== undefined && leftMs > 0 ? leftMs : undefined
  useEffect(() => {
    if (wakeIn === undefined) return
    const timer = window.setTimeout(() => {
      setWakes((wakes) => wakes + 1)
    }, wakeIn)
    return function stop() {
      window.clearTimeout(timer)
    }
  }, [wakeIn])

  /* Only the change from "running" to "over" sounds the horn, not a reload after it. */
  const wasOver = useRef(over)
  useEffect(() => {
    if (over && !wasOver.current && !silent) soundHorn()
    wasOver.current = over
  }, [over, silent])

  return {
    label: <Digits from={from} total={total} events={events} over={over} />,
    over,
    paused: state.paused,
  }
}
