import { type MessageKey } from '@repo/i18n'

/**
 * The pt-BR messages loaded so far: the app's one `intl` reads them, and so
 * does the document head. Each area is added by the code that names its ids
 * (see `vite/messages-by-area.ts`), before that code can render; nothing
 * else writes here.
 */
export const loadedMessages: Record<string, string> = {}

/**
 * Adds message areas. Called by the build, at the top of the modules that use them
 * (`vite/messages-by-area.ts` writes the import, which Knip cannot see).
 * @public
 */
export function addMessages(...areas: readonly Readonly<Record<string, string>>[]): void {
  for (const area of areas) Object.assign(loadedMessages, area)
}

/** A message's plain text outside React, as in the document head. */
export function messageText(id: MessageKey): string {
  return loadedMessages[id] ?? id
}
