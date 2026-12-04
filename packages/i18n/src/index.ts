import { type ptBR } from './messages/pt-BR/index'

export const defaultLocale = 'pt-BR'

export type Locale = typeof defaultLocale
/**
 * Every message id, checked against all areas. The texts themselves are not
 * exported from here: the web app's build loads each area with the code that
 * uses it (apps/web/vite/messages-by-area.ts).
 */
export type MessageKey = keyof typeof ptBR
