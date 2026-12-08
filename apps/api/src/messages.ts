import { type MessageKey } from '@repo/i18n'
import { common } from '@repo/i18n/pt-BR/common'
import { signIn } from '@repo/i18n/pt-BR/sign-in'

/*
 * The few messages the API writes itself (the sign-in email), from the same
 * pt-BR areas the web app shows. Imported whole: the API is one bundle on a
 * server, not a first script, so there is nothing to split.
 */
const loaded: Readonly<Record<string, string>> = { ...common, ...signIn }

/** A message's plain text. */
export function messageText(id: MessageKey): string {
  return loaded[id] ?? id
}
