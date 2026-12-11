/*
 * Where a form, a sheet or a step puts the cursor when it opens: its first
 * field, so the person can start typing at once. A phone is the exception
 * when the field would open its keyboard over text that must be read first.
 */

const fields = [
  'input:not([type="hidden"])',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
  '[role="combobox"]',
  '[role="radio"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="slider"]',
  '[role="spinbutton"]',
].join(',')

/** What brings up a phone's keyboard. */
const typed = [
  'input:not([type="checkbox"],[type="radio"],[type="range"],[type="color"],[type="file"],[type="button"],[type="submit"],[type="reset"],[type="image"],[type="date"],[type="time"],[type="datetime-local"],[type="month"],[type="week"])',
  'textarea',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
].join(',')

/** How it was opened: Base UI's interaction types, or `undefined` when nothing says (a page loading). */
export type OpenedBy = 'mouse' | 'touch' | 'pen' | 'keyboard' | '' | undefined

function usable(element: HTMLElement): boolean {
  return (
    element.tabIndex >= 0 &&
    !element.matches(':disabled, [aria-disabled="true"], [readonly]') &&
    element.closest('[hidden], [aria-hidden="true"], [inert]') === null &&
    /* A step that is not shown, a collapsed section: nothing to land on. */
    element.getClientRects().length > 0
  )
}

/** A paragraph before the field: an explanation, a warning about money, a description. */
function readFirst(root: HTMLElement, field: HTMLElement): boolean {
  for (const paragraph of root.querySelectorAll('p')) {
    if (!(paragraph.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING)) break
    if (paragraph.closest('label') !== null || !usableText(paragraph)) continue
    return true
  }
  return false
}

function usableText(element: HTMLElement): boolean {
  return (
    element.textContent.trim() !== '' &&
    element.closest('[hidden], [aria-hidden="true"], .sr-only') === null &&
    element.getClientRects().length > 0
  )
}

function onPhone(openedBy: OpenedBy): boolean {
  if (openedBy !== undefined && openedBy !== '') return openedBy === 'touch'
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
}

/**
 * The field to focus inside `root`, or `null` to leave focus where the
 * surface puts it by default. `readFirst` is text above the body that is read
 * before acting, such as a sheet's description.
 */
export function firstField(
  root: HTMLElement | null,
  openedBy: OpenedBy,
  { readFirst: above = false }: { readFirst?: boolean } = {},
): HTMLElement | null {
  if (root === null) return null
  const field = [...root.querySelectorAll(fields)].find(
    (element): element is HTMLElement => element instanceof HTMLElement && usable(element),
  )
  if (field === undefined) return null
  if (onPhone(openedBy) && field.matches(typed) && (above || readFirst(root, field))) return null
  return field
}
