const KEY = 'twill.onboarded.v1'

/** First-run flag for the step-by-step intro pages. */
export function hasOnboarded(): boolean {
  try {
    return localStorage.getItem(KEY) === 'yes'
  } catch {
    return true
  }
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(KEY, 'yes')
  } catch {
    /* ignore */
  }
}

export function resetOnboarding(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
