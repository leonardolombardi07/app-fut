/** A short haptic tick, where the device supports it. */
export function buzz(pattern: number | number[] = 20): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
}
