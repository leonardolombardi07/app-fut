/** A short haptic tick on every session-day action, where the device supports it. */
export function buzz(pattern: number | number[] = 20): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
}
