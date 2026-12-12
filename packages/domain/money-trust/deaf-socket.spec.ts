import { describe, expect, it } from 'vitest'
import { socketGraceMs, untoldBySocket } from '../src/index'

/*
 * Trust in the live socket (data-loading.md section 17, "A deaf socket"): a
 * page slows its poll only while the socket proves it tells what moved. These
 * cases say which moves of a slow poll count against the socket.
 */

const told = new Map([
  ['g:aterro', 41],
  ['me:ana', 12],
])

describe('a deaf socket', () => {
  it('gives the socket a few seconds to tell what the poll found', () => {
    expect(socketGraceMs).toBe(5_000)
  })

  it('counts nothing against a socket that told every move', () => {
    const moved = [
      { subject: 'g:aterro', version: 41 },
      { subject: 'me:ana', version: 12 },
    ]
    expect(untoldBySocket(moved, told, 30)).toEqual([])
  })

  it('counts a move the socket never told', () => {
    const moved = [{ subject: 'd:quinta', version: 44 }]
    expect(untoldBySocket(moved, told, 30)).toEqual(moved)
  })

  it('counts a newer version than the socket told', () => {
    const moved = [{ subject: 'g:aterro', version: 45 }]
    expect(untoldBySocket(moved, told, 30)).toEqual(moved)
  })

  it('does not count a move from before the socket covered the feed', () => {
    const moved = [{ subject: 'd:quinta', version: 30 }]
    expect(untoldBySocket(moved, told, 30)).toEqual([])
  })

  it('judges a socket that has told nothing yet by the same rule', () => {
    const moved = [{ subject: 'g:aterro', version: 31 }]
    expect(untoldBySocket(moved, new Map(), 30)).toEqual(moved)
    expect(untoldBySocket([], new Map(), 30)).toEqual([])
  })
})
