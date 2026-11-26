import { type Membership } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'

/** Where someone stands in a group, as the roster lists them. */
export type RosterSection = 'admins' | 'members' | 'hired' | 'guests'

export const rosterSections: readonly RosterSection[] = ['admins', 'members', 'hired', 'guests']

export const rosterSectionTitle: Record<RosterSection, MessageKey> = {
  admins: 'roster.section.admins',
  members: 'roster.section.members',
  hired: 'roster.section.hired',
  guests: 'roster.section.guests',
}

export function sectionOf(membership: Membership): RosterSection {
  if (membership.role === 'admin') return 'admins'
  if (membership.role === 'guest') return 'guests'
  return membership.billing === 'hired' ? 'hired' : 'members'
}
