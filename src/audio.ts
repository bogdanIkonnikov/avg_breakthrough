type Cue = 'skate' | 'puck' | 'near' | 'fall' | 'record'
const cues = {
  skate: [130, 77, .12, .035],
  puck: [690, 190, .07, .08],
  near: [470, 840, .18, .07],
  fall: [155, 44, .35, .14],
  record: [525, 1047, .36, .07],
} as const

export class GameAudio {
  private context?: AudioContext
  unlock() {
    try {
      this.context ??= new AudioContext()
      void this.context.resume().catch(() => {})
    } catch { /* Gameplay is independent of audio support. */ }
  }
  suspend() { void this.context?.suspend().catch(() => {}) }
  play(cue: Cue) {
    const context = this.context
    if (context?.state !== 'running') return
    const [from, to, duration, volume] = cues[cue]
    const now = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = cue === 'skate' || cue === 'fall' ? 'triangle' : 'sine'
    oscillator.frequency.setValueAtTime(from, now)
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration)
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(.001, now + duration)
    oscillator.connect(gain).connect(context.destination)
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
    oscillator.start(now)
    oscillator.stop(now + duration)
  }
}
