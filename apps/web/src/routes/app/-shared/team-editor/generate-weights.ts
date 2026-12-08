import { type BalanceWeights } from '@repo/domain'
import { useSyncExternalStore } from 'react'
import { z } from 'zod'

/*
 * How much "Montar times automaticamente" weighs each aim, as the sheet's
 * sliders set it. An input of the sheet, never stored through the contract:
 * the last choice is remembered on this device only.
 */

/** Each slider runs from nothing to all of it; the middle is the balancer's own judgement. */
export const weightMax = 10
const middle = weightMax / 2

const Weight = z.number().int().min(0).max(weightMax)
const GenerateWeights = z.object({ level: Weight, affinity: Weight, positions: Weight })
export type GenerateWeights = z.infer<typeof GenerateWeights>
export const weightKeys = ['level', 'positions', 'affinity'] as const

export const defaultWeights: GenerateWeights = {
  level: middle,
  affinity: middle,
  positions: middle,
}

/** For the balancer. Without ties in sight, affinities weigh nothing: they are for organizers only. */
export function balanceWeightsOf(weights: GenerateWeights, ties: boolean): BalanceWeights {
  return {
    level: weights.level / middle,
    affinity: ties ? weights.affinity / middle : 0,
    positions: weights.positions / middle,
  }
}

const storageKey = 'teams:generate:weights'
const listeners = new Set<() => void>()

/* Parsed once per stored value, so the snapshot stays the same object while nothing changes. */
let cache: { raw: string | null; value: GenerateWeights } = { raw: null, value: defaultWeights }

function snapshot(): GenerateWeights {
  const raw = window.localStorage.getItem(storageKey)
  if (raw !== cache.raw) {
    let value = defaultWeights
    try {
      const parsed = GenerateWeights.safeParse(JSON.parse(raw ?? '{}'))
      if (parsed.success) value = parsed.data
    } catch {
      /* Something else wrote the key: the defaults hold. */
    }
    cache = { raw, value }
  }
  return cache.value
}

function onServer(): GenerateWeights {
  return defaultWeights
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function save(weights: GenerateWeights): void {
  const same = weightKeys.every((key) => weights[key] === defaultWeights[key])
  if (same) window.localStorage.removeItem(storageKey)
  else window.localStorage.setItem(storageKey, JSON.stringify(weights))
  for (const listener of listeners) listener()
}

/** The weights last chosen on this device, and how to change them. */
export function useGenerateWeights(): [GenerateWeights, (weights: GenerateWeights) => void] {
  return [useSyncExternalStore(subscribe, snapshot, onServer), save]
}
