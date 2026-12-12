import { type ResourceName, type SubjectKey } from '@repo/domain'

/** What the device holds of one subject: its version, and the `access` it was read under. */
export type HeldSubject = { version: number; access: string }

/**
 * The subject store's own index (docs/design/data-loading.md section 16,
 * "Decision 12"): which subjects hold each row, and what is held of each
 * subject. It is changed in step with the writes, never read back from the
 * collections: a sync commit may apply later than it is made. Device storage
 * (D2 piece 6) keeps it in the library's sync metadata, written in the same
 * commit as the rows, and rebuilds it from there when the tab comes to lead.
 */
export class SubjectIndex {
  /** The store's timeline the versions belong to. */
  epoch: string | undefined
  readonly #subjects = new Map<SubjectKey, HeldSubject>()
  readonly #holders = new Map<ResourceName, Map<string, Set<SubjectKey>>>()
  readonly #rows = new Map<SubjectKey, Map<ResourceName, Set<string>>>()

  subject(key: SubjectKey): HeldSubject | undefined {
    return this.#subjects.get(key)
  }

  subjects(): SubjectKey[] {
    return [...this.#subjects.keys()]
  }

  setSubject(key: SubjectKey, held: HeldSubject): void {
    this.#subjects.set(key, held)
  }

  /** Forget a subject's version: the next ask reads it whole. Its rows stay until dropped. */
  forgetVersion(key: SubjectKey): void {
    this.#subjects.delete(key)
  }

  isHeld(resource: ResourceName, rowKey: string): boolean {
    return (this.#holders.get(resource)?.get(rowKey)?.size ?? 0) > 0
  }

  /** The subjects holding a row, sorted: what the device keeps beside it. */
  holdersOf(resource: ResourceName, rowKey: string): string[] {
    return [...(this.#holders.get(resource)?.get(rowKey) ?? [])].sort()
  }

  /** Every subject holding a row, whether or not its version is known. */
  holders(): SubjectKey[] {
    return [...this.#rows.keys()]
  }

  hold(resource: ResourceName, rowKey: string, subject: SubjectKey): void {
    let byKey = this.#holders.get(resource)
    if (byKey === undefined) {
      byKey = new Map()
      this.#holders.set(resource, byKey)
    }
    let holders = byKey.get(rowKey)
    if (holders === undefined) {
      holders = new Set()
      byKey.set(rowKey, holders)
    }
    holders.add(subject)
    let byResource = this.#rows.get(subject)
    if (byResource === undefined) {
      byResource = new Map()
      this.#rows.set(subject, byResource)
    }
    let keys = byResource.get(resource)
    if (keys === undefined) {
      keys = new Set()
      byResource.set(resource, keys)
    }
    keys.add(rowKey)
  }

  /** The subject lets the row go; true when no subject holds it any more. */
  unhold(resource: ResourceName, rowKey: string, subject: SubjectKey): boolean {
    this.#rows.get(subject)?.get(resource)?.delete(rowKey)
    const byKey = this.#holders.get(resource)
    const holders = byKey?.get(rowKey)
    if (byKey === undefined || holders === undefined) return true
    holders.delete(subject)
    if (holders.size > 0) return false
    byKey.delete(rowKey)
    return true
  }

  /** Every row a subject holds, by resource: a copy, safe to change the index while reading it. */
  rowsOf(subject: SubjectKey): [ResourceName, string[]][] {
    const byResource = this.#rows.get(subject)
    if (byResource === undefined) return []
    return [...byResource].map(([resource, keys]) => [resource, [...keys]])
  }

  /** How many rows a subject holds, for the proof screen. */
  countOf(subject: SubjectKey): number {
    let count = 0
    for (const keys of this.#rows.get(subject)?.values() ?? []) count += keys.size
    return count
  }

  /** The subject is gone from the device: its version, and its claim on every row. */
  forgetSubject(subject: SubjectKey): void {
    this.#subjects.delete(subject)
    this.#rows.delete(subject)
  }
}
