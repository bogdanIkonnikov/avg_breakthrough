import { BALANCE as B } from './balance.ts'

export type Grip = -1 | 1
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const normalize = (axis: number) => Math.round(clamp(axis, -B.strafe, B.strafe))
export function random(seed: number) {
  let state = seed >>> 0
  return (max: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor(state / 4294967296 * max)
  }
}

