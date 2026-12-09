import {
  centavos,
  defaultRotationRules,
  defaultSlotMinutes,
  type Centavos,
  type CourtId,
  type EntryRule,
  type GroupColour,
  type GroupIcon,
  type InviteRequirement,
  type RotationRules,
  type SlotId,
  type SlotMinutes,
  type TeamSize,
  type Venue,
  type VenueId,
} from '@repo/domain'
import { newSlotId } from '@/lib/data'
import { type Weekday } from '@/lib/weekday'
import { type PictureDraft } from './picture-field'

/*
 * Everything a group can start with, held on the screen until "Criar grupo".
 * What `createGroup` takes goes in it; the rest is sent right after, as the
 * commands the group's Sobre uses (`send-extras.ts`).
 */

/**
 * A usual day before the group exists. The time is as typed, checked on
 * sending. A group has no list of places of its own: its places are the
 * venues of its days.
 */
export type DayDraft = {
  id: SlotId
  weekday: Weekday
  startTime: string
  durationMinutes: SlotMinutes
  venueId: VenueId
  courtId?: CourtId
  /** Absent: the court's own number. */
  playersPerTeam?: TeamSize
}

/** Someone made an organizer along with the group: a profile without an account, claimed later. */
export type OrganizerDraft = { key: string; firstName: string; lastName?: string }

export type GroupDraft = {
  name: string
  /** The main one first. Empty until a place is chosen. */
  days: readonly DayDraft[]
  rotation: RotationRules
  organizers: readonly OrganizerDraft[]
  monthlyFee: Centavos
  dropInFee: Centavos
  picture: PictureDraft | undefined
  icon: GroupIcon | null
  colour: GroupColour | null
  shortName: string | undefined
  entryPolicy: EntryRule
  /** Absent: no link is made. */
  invite: InviteRequirement | undefined
}

export const blankDraft: GroupDraft = {
  name: '',
  days: [],
  rotation: defaultRotationRules,
  organizers: [],
  monthlyFee: centavos(0),
  dropInFee: centavos(3000),
  picture: undefined,
  icon: null,
  colour: null,
  shortName: undefined,
  /* What `createGroup` gives a group. */
  entryPolicy: { kind: 'open' },
  invite: undefined,
}

/**
 * Starts from the day before it. The venue may not have been read yet, when it
 * was put in the app a moment ago: the day then names no court.
 */
export function dayAt(
  venueId: VenueId,
  venue: Venue | undefined,
  after: DayDraft | undefined,
): DayDraft {
  const [court, ...others] = venue?.courts ?? []
  return {
    id: newSlotId(),
    weekday: after?.weekday ?? 4,
    startTime: after?.startTime ?? '21:00',
    durationMinutes: after?.durationMinutes ?? defaultSlotMinutes,
    venueId,
    /* A venue with one court leaves nothing to choose. */
    ...(court !== undefined && others.length === 0 ? { courtId: court.id } : {}),
  }
}

/**
 * The same day at a place, with a team size: a court of the old venue never
 * goes with it. `undefined` is the court's own number. Always passed, never
 * defaulted, so turning the group's number off cannot bring the old one back.
 */
export function placed(
  day: DayDraft,
  place: { venueId: VenueId; courtId?: CourtId },
  playersPerTeam: TeamSize | undefined,
): DayDraft {
  return {
    id: day.id,
    weekday: day.weekday,
    startTime: day.startTime,
    durationMinutes: day.durationMinutes,
    venueId: place.venueId,
    ...(place.courtId === undefined ? {} : { courtId: place.courtId }),
    ...(playersPerTeam === undefined ? {} : { playersPerTeam }),
  }
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** The optional parts, as the steps after the first one. */
export type PartId = 'dias' | 'rodizio' | 'organizadores' | 'valores' | 'visual' | 'autorizacoes'

/** Whether a part was set to something other than what a new group gets anyway. */
export function partSet(draft: GroupDraft, part: PartId): boolean {
  switch (part) {
    case 'dias':
      return (
        draft.days.length > 1 ||
        draft.days.some(
          (day) => day.durationMinutes !== defaultSlotMinutes || day.playersPerTeam !== undefined,
        )
      )
    case 'rodizio':
      return !same(draft.rotation, defaultRotationRules)
    case 'organizadores':
      return draft.organizers.length > 0
    case 'valores':
      return draft.monthlyFee !== blankDraft.monthlyFee || draft.dropInFee !== blankDraft.dropInFee
    case 'visual':
      return (
        draft.picture !== undefined ||
        draft.icon !== null ||
        draft.colour !== null ||
        draft.shortName !== undefined
      )
    case 'autorizacoes':
      return draft.entryPolicy.kind !== 'open' || draft.invite !== undefined
  }
}
