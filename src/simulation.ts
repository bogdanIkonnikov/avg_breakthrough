import { BALANCE as B } from './balance.ts'

import { clamp, normalize, type Grip } from './math.ts'
import { advanceOpponent, opponent, type Obstacle, type Opponent } from './opponents.ts'
export { random, normalize, type Grip } from './math.ts'

import { Course, speedAt } from './course.ts'
import { puckOffset } from './puck.ts'

export class Simulation {
  x = B.width / 2
  tick = 0
  distance = 0
  lean = 0
  loss: 'body' | 'puck' | null = null
  bonus = 0
  bonusTick = -100
  opponents: Opponent[] = []
  private course: Course
  private pending: Obstacle[] = []
  get points() { return Math.floor(this.tick / B.hz) * B.timePoints + this.bonus }
  get visible() {
    return this.opponents.map(enemy => ({ ...advanceOpponent({ ...enemy }, this.distance, this.x), kind: enemy.kind, id: enemy.id }))
  }
  readonly seed: number
  readonly grip: Grip
  constructor(seed: number, grip: Grip = 1) { this.seed = seed; this.grip = grip; this.course = new Course(seed) }
  get puck() {
    const offset = puckOffset(this.tick, this.grip)
    return { x: this.x + offset.x, y: B.playerY + offset.y }
  }
  step(axis: number) {
    if (this.loss) return
    const next = clamp(this.x + normalize(axis), B.left, B.right)
    this.lean = next - this.x
    this.x = next
    this.tick++
    this.distance += speedAt(this.tick - 1)
    if (this.course.next < this.distance + B.playerY + 45) {
      this.pending.push(...this.course.generate(this.tick).specs)
    }
    while (this.pending[0] && this.pending[0].at < this.distance + B.playerY + 45) {
      this.opponents.push(opponent(this.pending.shift()!))
    }
    const puck = this.puck
    for (const enemy of this.opponents) {
      const pose = advanceOpponent(enemy, this.distance, this.x)
      const dx = this.x - pose.x
      const dy = B.playerY - pose.y
      const separation = dx * dx + dy * dy
      const puckDx = puck.x - pose.stickX
      const puckDy = puck.y - pose.stickY
      if (separation < B.bodyRadius ** 2) this.loss = 'body'
      else if (pose.active && puckDx ** 2 + puckDy ** 2 < B.stealRadius ** 2) this.loss = 'puck'
      if (this.loss) return
      enemy.nearest = Math.min(enemy.nearest, separation)
      if (!enemy.passed && dy < -65) {
        enemy.passed = true
        if (enemy.nearest < B.near ** 2) {
          this.bonus += B.nearPoints
          this.bonusTick = this.tick
        }
      }
    }
    this.opponents = this.opponents.filter(enemy => enemy.at + 230 > this.distance)
  }
}
