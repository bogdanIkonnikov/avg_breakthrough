import { BALANCE as B } from './balance.ts'

export class FixedClock {
  private units = 0
  reset() { this.units = 0 }
  advance(ms: number, step: () => void) {
    this.units += Math.min(ms, 100) * B.hz
    while (this.units + 1e-7 >= 1000) {
      this.units -= 1000
      step()
    }
  }
}
