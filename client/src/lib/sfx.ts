let context: AudioContext | null = null

function audioEnabled(): boolean {
  try {
    return localStorage.getItem('twill.audio') !== 'off'
  } catch {
    return true
  }
}

function ensureContext(): AudioContext | null {
  if (!audioEnabled()) return null
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    context = new Ctor()
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

/** Synthesised UI blips — no binary assets required. */
export function blip(kind: 'roll' | 'move' | 'thread' | 'win' | 'error'): void {
  const ctx = ensureContext()
  if (!ctx) return
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.connect(gain)
  gain.connect(ctx.destination)

  const settings: Record<typeof kind, { freq: number; end: number; duration: number; type: OscillatorType }> = {
    roll: { freq: 320, end: 180, duration: 0.16, type: 'triangle' },
    move: { freq: 440, end: 620, duration: 0.12, type: 'sine' },
    thread: { freq: 660, end: 880, duration: 0.18, type: 'sine' },
    win: { freq: 520, end: 1040, duration: 0.5, type: 'triangle' },
    error: { freq: 200, end: 140, duration: 0.18, type: 'square' },
  }
  const s = settings[kind]

  osc.type = s.type
  osc.frequency.setValueAtTime(s.freq, now)
  osc.frequency.exponentialRampToValueAtTime(s.end, now + s.duration)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + s.duration)
  osc.start(now)
  osc.stop(now + s.duration + 0.02)
}

export function setAudioEnabled(enabled: boolean): void {
  try {
    localStorage.setItem('twill.audio', enabled ? 'on' : 'off')
  } catch {
    /* ignore */
  }
}

export function isAudioEnabled(): boolean {
  return audioEnabled()
}
