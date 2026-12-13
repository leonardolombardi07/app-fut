import { describe, expect, it } from 'vitest'
import {
  historyDayContent,
  keptFormat,
  keptFormatOf,
  keptRevision,
  namedResources,
  subjectContent,
} from '../src/index'

/*
 * What a device keeps across builds (data-loading.md section 17): subjects
 * kept under another format are never read "since". The kept file is named by
 * its format and any other is removed, so they are read whole. These cases say
 * when the format changes.
 */

const content = { subjectContent, historyDayContent, namedResources }

describe('the kept format', () => {
  it('is this build revision and content', () => {
    expect(keptFormat).toBe(keptFormatOf(keptRevision, content))
    expect(keptFormat).toMatch(/^\d+-[0-9a-z]+$/)
  })

  it('stays the same for the same subjects', () => {
    expect(keptFormatOf(1, content)).toBe(
      keptFormatOf(1, {
        subjectContent: { ...subjectContent },
        historyDayContent: [...historyDayContent],
        namedResources: [...namedResources],
      }),
    )
  })

  it('changes when a resource moves to another subject', () => {
    const moved = {
      subjectContent: {
        ...subjectContent,
        core: subjectContent.core.filter((name) => name !== 'bookings'),
        day: [...subjectContent.day, 'bookings'],
      },
      historyDayContent,
      namedResources,
    }
    expect(keptFormatOf(1, moved)).not.toBe(keptFormatOf(1, content))
  })

  it('changes when a subject names one more kind of row', () => {
    const fewer = { ...content, namedResources: namedResources.filter((name) => name !== 'series') }
    expect(keptFormatOf(1, fewer)).not.toBe(keptFormatOf(1, content))
  })

  it('changes when the revision is raised by hand', () => {
    expect(keptFormatOf(2, content)).not.toBe(keptFormatOf(1, content))
  })
})
