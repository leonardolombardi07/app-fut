import { stableHash } from './hash'
import { historyDayContent, namedResources, subjectContent } from './subjects'

/*
 * What a device's kept subjects were made under (docs/design/data-loading.md
 * section 17, "What the device keeps across builds"). A device may hold
 * subjects kept by an older build: if what a subject carries has changed
 * since, a "since" read from its kept version would never bring the rows the
 * new build expects, and the screen would show less than there is. So the
 * kept file is named by its format, and a file of any other format is
 * removed at start: every subject is then read whole. Each collection's own
 * `schemaVersion` (derived from its schema) covers a changed row shape; this
 * covers a changed meaning.
 */

/**
 * Raised by hand when what a subject carries changes in a way the content
 * lists below do not show: which subject a placement puts a row in, which
 * rows of a named kind a subject names, what a kept marker means. Which
 * kinds travel named is in the content (`namedResources`): a device that
 * held a championship before its league travelled beside it would read it
 * "since" and never get the league.
 */
export const keptRevision = 1

/** The format of what is kept: the revision and the subjects' content, as one short name. */
export function keptFormatOf(revision: number, content: unknown): string {
  return `${String(revision)}-${stableHash(JSON.stringify(content)).toString(36)}`
}

/** This build's format. */
export const keptFormat = keptFormatOf(keptRevision, {
  subjectContent,
  historyDayContent,
  namedResources,
})
