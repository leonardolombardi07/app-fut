import type { MessageKey } from '@repo/i18n'

// Makes every react-intl message id a checked key: a misspelt id fails type-check.
declare global {
  namespace FormatjsIntl {
    interface Message {
      ids: MessageKey
    }
  }
}
