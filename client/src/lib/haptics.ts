/**
 * Turn alerts. Vibration is only available on devices that support it (most
 * Android browsers); everywhere else these calls do nothing, never throw.
 */
export function vibrateTurn(): void {
  try {
    navigator.vibrate?.([120, 70, 120])
  } catch {
    /* unsupported: the visual turn banner still shows */
  }
}

export function vibrateTap(): void {
  try {
    navigator.vibrate?.(30)
  } catch {
    /* ignore */
  }
}

export function vibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
}
