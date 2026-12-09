import { BALANCE as B } from './balance.ts'
import { clamp, random } from './math.ts'
import { advanceOpponent, opponent, type Kind, type Obstacle } from './opponents.ts'

const anchors = [56, 95, 134, 172, 210, 248, 286, 325, 364]
export const CHUNK = 720
export const FIRST_CHUNK = B.initialDistance - CHUNK / 2
const margin = 8

export function speedAt(tick: number) {
  return Math.min(B.maxSpeed, B.speed + Math.floor(tick / B.speedInterval))
}

export function witnessX(from: number, to: number, distance: number, start: number) {
  const reach = Math.floor(Math.max(0, distance - start) / B.maxSpeed) * B.strafe
  return from + clamp(to - from, -reach, reach)
}

export function safeTransition(specs: readonly Obstacle[], start: number, from: number, to: number) {
  if (witnessX(from, to, start + CHUNK, start) !== to) return false
  const enemies = specs.map(opponent)
  // Sample every integer unit of forward travel. The buffer covers the gap
  // between the discrete input controller and this reference trajectory.
  for (let distance = start; distance <= start + CHUNK; distance++) {
    const x = witnessX(from, to, distance, start)
    for (const enemy of enemies) {
      if (Math.abs(distance - enemy.at) > 85) continue
      const pose = advanceOpponent(enemy, distance, x)
      const reach = enemy.kind === 'dash' ? B.dashTicks * B.dashStep : 0
      const bodyDx = Math.max(0, Math.abs(x - (reach ? enemy.x : pose.x)) - reach)
      const bodyDy = B.playerY - pose.y
      if (bodyDx ** 2 + bodyDy ** 2 < (B.bodyRadius + margin) ** 2) return false
      if (!pose.active) continue
      // Check the entire puck corridor, from either starting grip, even if a tap and a steal coincide.
      const stickDx = Math.max(0,
        (reach ? Math.abs(x - enemy.x) - reach - 23 : Math.abs(x - pose.stickX)) - B.puckX)
      const puckFront = B.playerY - B.puckY
      const stickDy = puckFront - pose.stickY
      if (stickDx ** 2 + stickDy ** 2 < (B.stealRadius + margin) ** 2) return false
    }
  }
  return true
}

export class Course {
  next = FIRST_CHUNK
  anchor = B.width / 2
  private previous: Obstacle[] = []
  private index = 0
  private pick: (max: number) => number

  constructor(seed: number) { this.pick = random(seed) }

  generate(tick: number) {
    const start = this.next
    const index = this.index++
    const first = index === 0
    const recovery = index % B.restEvery === B.restEvery - 1
    const at = start + CHUNK / 2
    const side = this.pick(2) || first ? 1 : -1
    const lane = this.pick(3)
    const mirror = (x: number) => side === 1 ? x : B.width - x
    const obstacle = (slot: number, x: number, shift: number, kind: Kind = 'wall'): Obstacle =>
      ({ id: index * 8 + slot, x: mirror(x), at: at + shift, kind, side })
    const patrol: Kind = tick >= B.patrolFrom ? 'patrol' : 'wall'
    const interceptor: Kind = tick >= B.dashFrom ? 'dash' : 'wall'
    const outer = 76 + 42 * lane
    const chase = interceptor === 'dash' && index % 2 === 1
    const primary = chase ? [obstacle(0, 65, -125, 'dash'), obstacle(1, 108, -40),
      obstacle(2, 118, 60, patrol), obstacle(3, 206, 155)] : [
      obstacle(0, outer, -125, patrol), obstacle(1, 292, -65),
      obstacle(2, 164, 40, patrol), obstacle(3, 324, 145),
    ]
    const stages = first ? [[
      obstacle(0, 210, 0), obstacle(1, 106, 105), obstacle(2, 317, 105),
    ]] : recovery ? [[obstacle(0, 172 + 38 * lane, 0, 'wall')]] : [
      primary,
      [obstacle(4, 88, -100, patrol), obstacle(5, 302, -100),
        obstacle(6, outer + 45, 70), obstacle(7, 302, 170)],
    ]
    const offset = this.pick(anchors.length)
    const order = [...anchors.slice(offset), ...anchors.slice(0, offset)]
    // Favor routes that require changing position, even when a straight line also passes.
    order.sort((a, b) => Number(Math.abs(a - this.anchor) < 70) - Number(Math.abs(b - this.anchor) < 70))
    const accept = (specs: Obstacle[], to: number) =>
      safeTransition([...this.previous, ...specs], start, this.anchor, to)
    let specs: Obstacle[] = []
    let to = this.anchor
    let fallback = false
    for (const stage of [...stages, [obstacle(0, 210, 0)]]) {
      const preferred = order.find(anchor => accept(stage, anchor))
      if (preferred === undefined) { fallback = true; continue }
      specs = stage
      to = preferred
      break
    }
    if (!specs.length && !accept(specs, to)) throw new Error('Invalid clear segment')
    const segment = { start, from: this.anchor, to, specs, fallback }
    this.previous = specs
    this.anchor = to
    this.next += CHUNK
    return segment
  }
}
