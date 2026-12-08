import { type AttributeGroup } from '@repo/domain'

/** In reading order: why, who, how to pick a number, then what each one means. */
export const guideSections = [
  'purpose',
  'who',
  'scale',
  'attributes',
  'playstyles',
  'professionals',
] as const
export type GuideSection = (typeof guideSections)[number]

/** Where the guide opens: a section, or one attribute group, unfolded, inside "attributes". */
export type GuideTarget = GuideSection | AttributeGroup
