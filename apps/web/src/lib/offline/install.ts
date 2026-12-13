/*
 * Whether this is an iPhone or iPad running the app in Safari and not from
 * the home screen (docs/design/offline-day.md, section 9). There the browser
 * clears a site's storage after seven days without a visit, so what a person
 * keeps for a day with no connection can go; installed, it stays.
 */

/** An iPad says it is a Mac; only it has a touch screen. */
function isApple(): boolean {
  const agent = navigator.userAgent
  return (
    /iPhone|iPad|iPod/.test(agent) || (agent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  )
}

function installed(): boolean {
  if ('standalone' in navigator && navigator.standalone === true) return true
  return window.matchMedia('(display-mode: standalone)').matches
}

export function needsInstall(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false
  return isApple() && !installed()
}
