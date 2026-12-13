/*
 * A screen's code that could not be fetched is the network's story too: with
 * no connection, a screen never opened on this release is not on the device
 * (the offline worker keeps the shell and a held day's screens, not every
 * screen: docs/design/offline-day.md). The screen says "could not load", not
 * that something broke. Told by the message each engine gives a failed
 * `import()`, so this file imports nothing and the first script can use it.
 */

const failedImport = [
  /* Chromium */
  'Failed to fetch dynamically imported module',
  /* Firefox */
  'error loading dynamically imported module',
  /* Safari */
  'Importing a module script failed',
  /* Vite's own wrapper around a preload that failed */
  'Unable to preload',
]

/** Whether an error is a piece of the app's code that did not arrive. */
export function isCodeLoadFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return failedImport.some((text) => error.message.includes(text))
}
