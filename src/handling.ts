import { BALANCE as B } from './balance.ts'
import type { Grip } from './math.ts'
import { puckOffset, strokeAt } from './puck.ts'

/** The blade follows the glide with a small lead between contacts. */
export function stickHandling(tick: number, grip: Grip, reduced: boolean, fall: number) {
  const { progress, glide, side } = strokeAt(tick, grip)
  const puck = puckOffset(tick, grip)
  const lift = Math.sin(Math.PI * progress)
  const forehand = side === grip ? 1 - glide : glide
  const stickX = side * (B.puckX * (1 - 2 * glide) - 4.5 * lift) - grip * 3 * (1 - forehand)
  return {
    stickX,
    stickY: -B.puckY - 1.5 * forehand,
    puckX: puck.x + (side * -29 + 10) * fall,
    puckY: puck.y - fall * 25,
    wrist: reduced ? 0 : (side * grip) * lift * .68,
    reach: reduced ? 0 : lift * .68,
    spin: reduced ? 0 : tick * .25,
  }
}

export type StickHandling = ReturnType<typeof stickHandling>
