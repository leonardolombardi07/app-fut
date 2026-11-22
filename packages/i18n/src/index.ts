import { ptBR } from './messages/pt-BR/index'

export const defaultLocale = 'pt-BR'
export const messages = { 'pt-BR': ptBR } as const

export type Locale = keyof typeof messages
export type MessageKey = keyof typeof ptBR
