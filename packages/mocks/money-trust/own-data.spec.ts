import { AttachmentId, GroupId, Instant, PlayerId } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { ownRows, type OwnRows } from '@repo/rules/own-data'
import { mockSubjectReader, mockSubjectSource } from '@repo/rules/subjects'
import { harness, ids, people, type Harness, type Person } from './fixture'

/*
 * What a person downloads of themself (C29.5, LGPD access): their own rows
 * and the rows about them, each as the app sends it to them, and never
 * another person's private data.
 */

async function fileOf(world: Harness, as: Person): Promise<OwnRows> {
  const log = world.subjectLog
  if (log === undefined) throw new Error('This world keeps no subjects')
  return await ownRows(
    mockSubjectSource(world.db, log),
    mockSubjectReader(world.db, people[as], Instant.parse(world.now().toISOString())),
  )
}

function charge(entryId: string, playerId: string, amount: number) {
  return { entryId, groupId: ids.group, playerId, amount, reason: 'other' }
}

const mine = { channel: 'phone', entry: { value: '5521922222222', audience: 'nobody' } }
const theirs = { channel: 'whatsapp', entry: { value: '5521911111111', audience: 'groups' } }

/** A world where the member and a group-mate each have money, a contact and a birth date. */
function world(): Harness {
  const world = harness({ subjects: true })
  world.ok('addCharge', charge('fee-member', people.member, 2500), 'admin')
  world.ok('addCharge', charge('fee-monthly', people.monthly, 3000), 'admin')
  world.ok('setContact', mine, 'member')
  world.ok('setContact', theirs, 'monthly')
  world.ok('updatePerson', { birthDate: '1991-04-05' }, 'member')
  world.ok('updatePerson', { birthDate: '1988-07-09' }, 'monthly')
  return world
}

describe('a person downloading their own data', () => {
  it('holds their own Person, contact, birth date and money', async () => {
    const file = await fileOf(world(), 'member')
    const own = JSON.stringify(file.theirs)
    expect(own).toContain('5521922222222')
    expect(own).toContain('1991-04-05')
    const [group] = file.groups
    expect(group?.groupId).toBe(ids.group)
    expect(group?.rows.ledger).toEqual([
      expect.objectContaining({ id: 'fee-member', playerId: people.member, amount: 2500 }),
    ])
  })

  it("never holds a group-mate's contact, birth date or money, nor a group they are not in", async () => {
    const file = await fileOf(world(), 'member')
    const whole = JSON.stringify(file)
    expect(whole).not.toContain('5521911111111')
    expect(whole).not.toContain('1988-07-09')
    expect(whole).not.toContain('fee-monthly')
    expect(file.groups.map((group) => group.groupId)).toEqual([ids.group])
    expect(whole).not.toContain(ids.otherGroup)
  })

  it('leaves out what an organizer only recorded about someone else', async () => {
    const file = await fileOf(world(), 'admin')
    const whole = JSON.stringify(file)
    expect(whole).not.toContain('fee-member')
    expect(whole).not.toContain('fee-monthly')
  })

  it('holds only their own for someone in no group', async () => {
    const file = await fileOf(world(), 'outsider')
    expect(file.groups).toEqual([])
    expect(JSON.stringify(file.theirs)).not.toContain(people.member)
  })

  it("holds the files they uploaded, and not a group-mate's", async () => {
    const store = world()
    /* Uploaded before anything names it: only the uploader may see it. */
    function upload(id: string, by: string) {
      store.db.put('attachments', {
        id: AttachmentId.parse(id),
        groupId: GroupId.parse(ids.group),
        name: 'comprovante.jpg',
        contentType: 'image/jpeg',
        size: 1000,
        uploadedBy: PlayerId.parse(by),
        at: Instant.parse(store.now().toISOString()),
      })
    }
    upload('member-receipt', people.member)
    upload('monthly-receipt', people.monthly)
    const file = await fileOf(store, 'member')
    expect(file.groups[0]?.rows.attachments).toEqual([
      expect.objectContaining({ id: 'member-receipt' }),
    ])
    expect(JSON.stringify(file)).not.toContain('monthly-receipt')
  })

  it('reads only: the store is the same after', async () => {
    const store = world()
    const before = store.snapshot()
    await fileOf(store, 'member')
    expect(store.snapshot()).toBe(before)
  })
})
