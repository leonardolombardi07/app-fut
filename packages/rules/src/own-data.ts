import { subjectKey, type SubjectAnswer, type SubjectKey } from '@repo/domain'
import { answerSubjects, type SubjectReader, type SubjectSource } from './subjects'

/*
 * What a person downloads of themself (LGPD access, C29.5): their own
 * subject whole, and in each group, day and championship they may open, the
 * rows about them: that name one of their selves anywhere, other than only as
 * who did something (`namesTheActor`). Every row is read as the subjects send
 * it to them, so the file never holds a row or a field the app would not
 * show them: what the read rules hide from them (another person's contact,
 * birth date or money, a tie between others) stays hidden here too.
 */

/** Rows by resource, each as the reader is sent it. */
export type OwnRowsBy = Record<string, unknown[]>

/** One group's rows that name the person. */
export type OwnGroup = { groupId: string; name: string | null; rows: OwnRowsBy }

export type OwnRows = {
  /** Their own subject (`me`), whole: their Person, Players, photos and the rest. */
  theirs: OwnRowsBy
  /** In each group they may open, what names them: its core, history, days and championships. */
  groups: OwnGroup[]
  /** Championships of no group that name them. */
  championships: OwnRowsBy
}

/** As many subjects as one request may ask (`SubjectsRequest`). */
const perRequest = 20

/**
 * A key that names who did something (who recorded a charge, who edited an
 * attribute, who undid it): the row is the group's record of its own
 * business, about whoever else it names. Two are the subject's own: who paid
 * is the one whose money it is, and an uploaded file is its uploader's (as
 * erasure counts it).
 */
const ownedBy = new Set(['paidBy', 'uploadedBy'])

function namesTheActor(key: string): boolean {
  return key === 'by' || key === 'actor' || (key.endsWith('By') && !ownedBy.has(key))
}

/** Whether a value names one of these ids other than as who did something, at any depth. */
function names(value: unknown, selves: ReadonlySet<string>): boolean {
  if (typeof value === 'string') return selves.has(value)
  if (Array.isArray(value)) return value.some((item) => names(item, selves))
  if (typeof value !== 'object' || value === null) return false
  return Object.entries(value).some(([key, inner]) => !namesTheActor(key) && names(inner, selves))
}

function idsOf(rows: unknown[] | undefined): { id: string; groupId?: string }[] {
  const found: { id: string; groupId?: string }[] = []
  for (const row of rows ?? []) {
    if (typeof row !== 'object' || row === null) continue
    const id: unknown = Reflect.get(row, 'id')
    const groupId: unknown = Reflect.get(row, 'groupId')
    if (typeof id !== 'string') continue
    found.push(typeof groupId === 'string' ? { id, groupId } : { id })
  }
  return found
}

/** Rows kept once each, by resource, in the order first seen. */
class Bucket {
  private readonly seen = new Map<string, Map<string, unknown>>()

  add(resource: string, rows: readonly unknown[], selves: ReadonlySet<string> | undefined): void {
    let kept = this.seen.get(resource)
    for (const row of rows) {
      if (selves !== undefined && !names(row, selves)) continue
      if (kept === undefined) {
        kept = new Map()
        this.seen.set(resource, kept)
      }
      kept.set(JSON.stringify(row), row)
    }
  }

  rows(): OwnRowsBy {
    return Object.fromEntries(
      [...this.seen].map(([resource, kept]) => [resource, [...kept.values()]]),
    )
  }
}

/** Everything of theirs the subjects send this reader (`OwnRows`). Reads only. */
export async function ownRows(source: SubjectSource, reader: SubjectReader): Promise<OwnRows> {
  async function whole(
    keys: readonly SubjectKey[],
  ): Promise<Extract<SubjectAnswer, { kind: 'whole' }>[]> {
    const answers: Extract<SubjectAnswer, { kind: 'whole' }>[] = []
    for (let at = 0; at < keys.length; at += perRequest) {
      const answer = await answerSubjects(source, reader, {
        subjects: keys.slice(at, at + perRequest).map((key) => ({ key })),
      })
      for (const subject of answer.subjects) if (subject.kind === 'whole') answers.push(subject)
    }
    return answers
  }

  const groupIds = [...reader.standing.keys()].sort()
  const first = await whole([
    subjectKey('me', reader.person),
    ...groupIds.flatMap((group) => [subjectKey('core', group), subjectKey('history', group)]),
  ])
  const theirs = new Bucket()
  const groups = new Map<string, { name: string | null; bucket: Bucket }>()
  const championships = new Bucket()
  /* The days and championships their groups list. */
  const days = new Set<string>()
  const cups = new Set<string>()

  function groupBucket(group: string): Bucket {
    let entry = groups.get(group)
    if (entry === undefined) {
      entry = { name: null, bucket: new Bucket() }
      groups.set(group, entry)
    }
    return entry.bucket
  }

  for (const answer of first) {
    const [kind, ...rest] = answer.key.split(':')
    const id = rest.join(':')
    if (kind === 'me') {
      for (const [resource, rows] of Object.entries(answer.rows))
        theirs.add(resource, rows, undefined)
      continue
    }
    const bucket = groupBucket(id)
    const entry = groups.get(id)
    const [group] = idsOf(answer.rows.groups)
    const groupRow = answer.rows.groups?.[0]
    if (
      entry !== undefined &&
      group !== undefined &&
      typeof groupRow === 'object' &&
      groupRow !== null
    ) {
      const name: unknown = Reflect.get(groupRow, 'name')
      if (typeof name === 'string') entry.name = name
    }
    for (const session of idsOf(answer.rows.sessions)) days.add(session.id)
    for (const cup of idsOf(answer.rows.competitions)) cups.add(cup.id)
    for (const [resource, rows] of Object.entries(answer.rows))
      bucket.add(resource, rows, reader.selves)
  }

  /* And the days they were hired to play in a group not theirs, read as an outsider reads them. */
  for (const day of reader.rules.days) days.add(day)
  const second = await whole([
    ...[...days].sort().map((day) => subjectKey('day', day)),
    ...[...cups].sort().map((cup) => subjectKey('cup', cup)),
  ])
  for (const answer of second) {
    const [kind, ...rest] = answer.key.split(':')
    const id = rest.join(':')
    /* The group a day or a championship is of, from its own row. */
    const own = idsOf(kind === 'day' ? answer.rows.sessions : answer.rows.competitions).find(
      (row) => row.id === id,
    )
    const group = own?.groupId
    const bucket = group === undefined ? championships : groupBucket(group)
    for (const [resource, rows] of Object.entries(answer.rows)) {
      bucket.add(resource, rows, reader.selves)
    }
  }

  return {
    theirs: theirs.rows(),
    groups: [...groups].map(([groupId, entry]) => ({
      groupId,
      name: entry.name,
      rows: entry.bucket.rows(),
    })),
    championships: championships.rows(),
  }
}
