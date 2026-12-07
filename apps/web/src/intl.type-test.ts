import type { MessageDescriptor } from 'react-intl'

/* If message ids stop being typed (intl.d.ts), the directive below is unused and type-check fails. */

export const known: MessageDescriptor = { id: 'home.next' }

// @ts-expect-error unknown message ids must not compile
export const unknown: MessageDescriptor = { id: 'does.not.exist' }
