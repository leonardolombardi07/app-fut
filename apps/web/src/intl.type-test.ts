import type { MessageDescriptor } from 'react-intl'

// Type-level test, checked by `tsc`. If message ids stop being typed (see intl.d.ts),
// the directive below becomes unused and type-check fails.

export const known: MessageDescriptor = { id: 'home.title' }

// @ts-expect-error unknown message ids must not compile
export const unknown: MessageDescriptor = { id: 'does.not.exist' }
