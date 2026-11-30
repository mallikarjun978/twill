import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const subscribers = new Set<() => void>()

/** Remembered across visits, so an installed app is never asked again. */
const DONE_KEY = 'twill.install.done'
const DISMISS_KEY = 'twill.install.dismissed'

function notify() {
  subscribers.forEach((listener) => listener())
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeFlag(key: string): void {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // Private mode can refuse storage; the session still behaves.
  }
}

export function installDone(): boolean {
  return readFlag(DONE_KEY)
}

export function markInstallDone(): void {
  writeFlag(DONE_KEY)
  notify()
}

export function installDismissed(): boolean {
  return readFlag(DISMISS_KEY)
}

export function dismissInstall(): void {
  writeFlag(DISMISS_KEY)
  notify()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    writeFlag(DONE_KEY)
    notify()
  })
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    navigatorWithStandalone.standalone === true
  )
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

/** Tracks the browser's install prompt so the UI can offer "Install TWILL". */
export function useInstall() {
  const [canInstall, setCanInstall] = useState(Boolean(deferredPrompt))
  const [installed, setInstalled] = useState(() => isStandalone() || installDone())

  useEffect(() => {
    // Already running as the installed app: record it so no prompt comes back.
    if (isStandalone()) markInstallDone()
    const sync = () => {
      setCanInstall(Boolean(deferredPrompt))
      setInstalled(isStandalone() || installDone())
    }
    subscribers.add(sync)
    sync()
    return () => {
      subscribers.delete(sync)
    }
  }, [])

  const install = async (): Promise<boolean> => {
    const prompt = deferredPrompt
    if (!prompt) return false
    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
      deferredPrompt = null
      if (choice.outcome === 'accepted') writeFlag(DONE_KEY)
      notify()
      return choice.outcome === 'accepted'
    } catch {
      deferredPrompt = null
      notify()
      return false
    }
  }

  return { canInstall, installed, ios: isIosDevice(), install }
}
