import { BALANCE as B } from './balance.ts'
import type { Grip } from './math.ts'

export function strokeAt(tick: number, grip: Grip) {
  const phase = tick % B.puckStroke
  const side = Math.floor(tick / B.puckStroke) % 2 ? -grip : grip
  const progress = phase / B.puckStroke
  const glide = progress * (1.55 - .55 * progress)
  return { progress, glide, side, contact: phase === 0 }
}

/** After a tap the puck coasts straight across the body and slows before the next tap. */
export function puckOffset(tick: number, grip: Grip) {
  const { glide, side } = strokeAt(tick, grip)
  return {
    x: side * Math.round(B.puckX - B.puckX * 2 * glide),
    y: -B.puckY,
  }
}
