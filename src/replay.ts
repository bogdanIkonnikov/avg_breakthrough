import { BALANCE as B } from './balance.ts'
import type { Grip } from './math.ts'
import { Simulation } from './simulation.ts'

export const MAX_TICKS = B.hz * 60 * 15
export const MAX_PAUSES = 300
export const MAX_RECORD_BYTES = 800_000
export interface Recording {
  ticks: number
  points: number
  actions: [number, number][]
  pauses: number[]
}
export function recording(value: unknown): Recording | null {
  if (!value || typeof value !== 'object') return null
  const { ticks, points, actions, pauses } = value as Recording
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS || !Number.isSafeInteger(points) || points < 0 ||
      !Array.isArray(actions) || actions.length > ticks ||
      !Array.isArray(pauses) || pauses.length > MAX_PAUSES) return null
  let last = -1
  let axis = 0
  for (const event of actions) {
    if (!Array.isArray(event) || event.length !== 2) return null
    const [tick, next] = event
    if (!Number.isInteger(tick) || tick <= last || tick >= ticks || !Number.isInteger(next) ||
        Math.abs(next) > B.strafe || next === axis) return null
    last = tick
    axis = next
  }
  last = 0
  for (const tick of pauses) {
    if (!Number.isInteger(tick) || tick <= last || tick >= ticks) return null
    last = tick
  }
  return { ticks, points, actions, pauses }
}

export function replay(seed: number, grip: Grip, record: Recording) {
  const sim = new Simulation(seed, grip)
  let axis = 0
  let cursor = 0
  while (sim.tick < record.ticks && !sim.loss) {
    if (record.actions[cursor]?.[0] === sim.tick) axis = record.actions[cursor++][1]
    sim.step(axis)
  }
  return sim.loss && sim.tick === record.ticks && sim.points === record.points
    ? { ticks: sim.tick, points: sim.points, distance: sim.distance, loss: sim.loss }
    : null
}
