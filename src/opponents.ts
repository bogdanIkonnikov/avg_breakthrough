import { BALANCE as B } from './balance.ts'
import { clamp } from './math.ts'

export type Kind = 'wall' | 'patrol' | 'dash'
export interface Obstacle {
  id: number
  kind: Kind
  x: number
  at: number
  side: -1 | 1
}
export interface Opponent extends Obstacle {
  target: number | null
  nearest: number
  passed: boolean
}

export function pose(enemy: Opponent, distance: number) {
  const relative = distance - enemy.at
  const y = B.playerY + relative
  let x = enemy.x
  if (enemy.kind === 'patrol') {
    const phase = ((distance / 4 + enemy.id * 13) % 192 + 192) % 192
    x += enemy.side * (48 - Math.abs(phase - 96))
  }
  if (enemy.kind === 'dash' && enemy.target !== null) x = enemy.target
  const warning = relative >= B.activeAt - B.windup * B.maxSpeed && relative < B.activeAt
  const active = relative >= B.activeAt && relative <= 21
  return { x, y, warning, active, stickX: x + enemy.side * 23, stickY: y + 13 }
}

export function advanceOpponent(enemy: Opponent, distance: number, x: number) {
  const relative = distance - enemy.at
  if (enemy.kind === 'dash' && relative >= B.activeAt && enemy.target === null) {
    enemy.target = enemy.x + clamp(x - enemy.x, -B.dashTicks * B.dashStep, B.dashTicks * B.dashStep)
    enemy.side = enemy.target < enemy.x ? -1 : 1
  }
  const position = pose(enemy, distance)
  if (enemy.kind !== 'dash' || enemy.target === null) return position
  const travel = Math.min(B.dashTicks, Math.floor((relative - B.activeAt) / 4) + 1) * B.dashStep
  const dashX = enemy.x + clamp(enemy.target - enemy.x, -travel, travel)
  return { ...position, x: dashX, stickX: dashX + enemy.side * 23 }
}

export function opponent(spec: Obstacle): Opponent {
  return { ...spec, target: null, nearest: Infinity, passed: false }
}
