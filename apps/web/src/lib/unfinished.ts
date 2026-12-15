/*
 * Areas the prototype shows but production cannot honour yet (C23.7): each is
 * on in the prototype and off in a build that talks to the real API
 * (`VITE_PROTOTYPE=0`). Its own variable overrides that either way, so one can
 * be turned on for a preview: "1" on, "0" off, unset follows the build.
 *
 * Off, an area is absent for everyone: no group sees it and its screens answer
 * the app's not-found. Each test is written out on the literal the build
 * replaces, so a guarded branch folds away where it is used. Kept a leaf, with
 * no imports, so a route may read it without adding to the first script.
 */

/** Channel switches and the ledger's reminder: nothing sends outside the app yet. */
export const notificationsShown =
  import.meta.env.VITE_SHOW_NOTIFICATIONS === '1' ||
  (import.meta.env.VITE_SHOW_NOTIFICATIONS !== '0' && import.meta.env.VITE_PROTOTYPE !== '0')

/** Identity verification: no partner checks documents yet. */
export const identityShown =
  import.meta.env.VITE_SHOW_IDENTITY === '1' ||
  (import.meta.env.VITE_SHOW_IDENTITY !== '0' && import.meta.env.VITE_PROTOTYPE !== '0')

/**
 * Forgetting a guest (C27.14): with the API's `ERASURES=on`, whose daily run
 * finishes it. Asking to be erased learns it from the API instead.
 */
export const erasuresShown =
  import.meta.env.VITE_SHOW_ERASURES === '1' ||
  (import.meta.env.VITE_SHOW_ERASURES !== '0' && import.meta.env.VITE_PROTOTYPE !== '0')

/** Court bookings and the venue's agenda: booking, paying or moving one is not real yet. */
export const bookingsShown =
  import.meta.env.VITE_SHOW_BOOKINGS === '1' ||
  (import.meta.env.VITE_SHOW_BOOKINGS !== '0' && import.meta.env.VITE_PROTOTYPE !== '0')
