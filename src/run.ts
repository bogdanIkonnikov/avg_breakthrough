import { BALANCE as B } from './balance.ts'
import { Simulation, type Grip } from './simulation.ts'
import { MAX_PAUSES, MAX_TICKS } from './replay.ts'

export class Run {
  phase: 'menu' | 'countdown' | 'playing' | 'paused' | 'fall' | 'result' = 'menu'
  simulation = new Simulation(1)
  remaining = 0
  actions: [number, number][] = []
  pauses: number[] = []
  private lastAxis = 0

  start(seed: number, grip: Grip = 1) {
    this.simulation = new Simulation(seed, grip)
    this.actions = []
    this.pauses = []
    this.lastAxis = 0
    this.countdown(3)
  }
  private countdown(seconds: number) {
    this.phase = 'countdown'
    this.remaining = seconds * B.hz
  }
  pause() {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return
    if (this.simulation.tick && this.pauses.length <= MAX_PAUSES && this.pauses.at(-1) !== this.simulation.tick) this.pauses.push(this.simulation.tick)
    this.phase = 'paused'
  }
  resume() { if (this.phase === 'paused') this.countdown(this.simulation.tick ? 2 : 3) }
  step(axis: number) {
    if (this.phase === 'countdown' && --this.remaining <= 0) this.phase = 'playing'
    else if (this.phase === 'fall' && --this.remaining <= 0) this.phase = 'result'
    else if (this.phase === 'playing') {
      if (this.simulation.tick < MAX_TICKS && axis !== this.lastAxis) {
        this.actions.push([this.simulation.tick, axis])
        this.lastAxis = axis
      }
      this.simulation.step(axis)
      if (this.simulation.loss) {
        this.phase = 'fall'
        this.remaining = 32
      }
    }
  }
}
