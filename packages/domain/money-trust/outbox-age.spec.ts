import { describe, expect, it } from 'vitest'
import { notSentAfterMs, tooOldToSend } from '../src'

/*
 * A tap kept on a device is sent for thirty days from when it was made, and
 * not after (owner, 2026-12-12): a month-old goal or presence is shown as not
 * sent, for the person to send again or let go. The wiring (the outbox stops,
 * lists it, sends again under a new id) is proven on /dev/outbox; that a new
 * id cannot write the same action twice is in the mocks' results.spec.ts.
 */

const madeAt = Date.parse('2026-11-01T12:00:00.000Z')
const day = 24 * 60 * 60 * 1000

describe('how long a waiting tap is sent', () => {
  it('is thirty days', () => {
    expect(notSentAfterMs).toBe(30 * day)
  })

  it('sends it up to thirty days after it was made, and not a moment later', () => {
    expect(tooOldToSend(madeAt, madeAt)).toBe(false)
    expect(tooOldToSend(madeAt, madeAt + 29 * day)).toBe(false)
    expect(tooOldToSend(madeAt, madeAt + 30 * day)).toBe(false)
    expect(tooOldToSend(madeAt, madeAt + 30 * day + 1)).toBe(true)
    expect(tooOldToSend(madeAt, madeAt + 365 * day)).toBe(true)
  })

  it('counts from when it was made, so a clock moved back never makes it old', () => {
    expect(tooOldToSend(madeAt, madeAt - 5 * day)).toBe(false)
  })
})
