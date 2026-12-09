import Phaser from 'phaser'
import { BALANCE as B } from './balance.ts'
import type { Run } from './run.ts'
import type { Simulation } from './simulation.ts'
import { stickHandling } from './handling.ts'
import { random } from './math.ts'
import { awayJersey, homeJersey } from './jerseys.ts'
import { looks, type Player } from './players.ts'

const ice = 0xdce9ee
const black = 0x161724
const skin = looks.map(color => Number.parseInt(color.slice(1), 16))
const draw = random(53)
const scratches = Array.from({ length: 60 }, () => [28 + draw(358), draw(720), 4 + draw(36)] as const)

export interface ArenaLayers {
  ice: Phaser.GameObjects.Graphics
  emblems: Phaser.GameObjects.Image[]
  action: Phaser.GameObjects.Graphics
}

export function paint({ ice: surface, emblems, action: g }: ArenaLayers, run: Run, kit: Player, reduced: boolean, enemies: Simulation['visible'], models: boolean) {
  const sim = run.simulation
  const menu = run.phase === 'menu'
  const fall = run.phase === 'fall' ? (32 - run.remaining) / 32 : Number(run.phase === 'result')
  const shift = reduced ? 0 : Math.round(Math.sin(fall * 29) * (1 - fall) * 5)
  const flow = menu ? 86 : sim.distance
  surface.clear().setPosition(shift, 0).fillStyle(ice).fillRect(-6, 0, B.width + 12, B.height)
  for (const [x, origin, length] of scratches) {
    const y = (origin + flow) % 720
    surface.lineStyle(1, 0x497b99, .15).lineBetween(x, y, x + 3, y + length)
    surface.lineStyle(1, 0xffffff, .7).lineBetween(x + 2, y + 3, x + 6, y + length)
  }
  const centerY = flow % 440
  let emblemIndex = 0
  for (let line = -2; line <= 3; line++) {
    const y = centerY + line * 220
    const center = line % 2 === 0
    surface.lineStyle(center ? 5 : 6, center ? 0xb42748 : 0x3e84af, .45).lineBetween(17, y, 403, y)
    if (center) {
      surface.lineStyle(2, 0xb42748, .37).strokeCircle(210, y, 54)
      emblems[emblemIndex++].setPosition(B.width / 2 + shift, y)
    } else {
      for (const x of [105, 315]) {
        surface.fillStyle(0xb42748, .37).fillCircle(x, y + 39, 3.2)
        surface.lineStyle(1.2, 0xb42748, .31)
          .lineBetween(x - 9, y + 32, x - 9, y + 37)
          .lineBetween(x + 9, y + 32, x + 9, y + 37)
      }
    }
  }
  g.clear().setPosition(shift, 0)
  for (const x of [0, 402]) {
    g.fillStyle(black).fillRect(x - 6, 0, 30, 720)
    g.fillStyle(0xfae8d1).fillRect(x + (x ? 0 : 13), 0, 5, 720)
    for (let y = flow % 100 - 100; y < 720; y += 100) {
      g.fillStyle(0xb91d38).fillRect(x + (x ? 5 : 2), y + 3, 10, 64)
      g.fillStyle(0xf4eee2, .4).fillRect(x + (x ? 5 : 2), y + 12, 10, 3)
    }
  }
  for (const enemy of enemies) {
    if (enemy.y < -50 || enemy.y > 770) continue
    const { x, y, stickX, stickY } = enemy
    if (models) {
      shadow(g, x, y, 42, 28)
      continue
    }
    g.lineStyle(5, enemy.active ? 0xa91b30 : black).lineBetween(x, y, stickX, stickY)
    g.fillStyle(black, .17).fillEllipse(x + 3, y + 10, 44, 27)
    const jersey = awayJersey(sim.seed, enemy.id)
    g.fillStyle(jersey.accent).fillEllipse(x, y, enemy.kind === 'wall' ? 45 : 37, 32)
    g.fillStyle(jersey.cloth).fillEllipse(x, y, enemy.kind === 'wall' ? 39 : 32, 27)
    g.fillStyle(jersey.stripe)
    if (enemy.kind === 'wall') g.fillRect(x - 17, y - 6, 34, 5)
    if (enemy.kind === 'patrol') g.fillTriangle(x - 16, y + 4, x - 7, y - 3, x - 7, y + 11).fillTriangle(x + 16, y + 4, x + 7, y - 3, x + 7, y + 11)
    if (enemy.kind === 'dash') g.fillTriangle(x, y - 17, x - 17, y + 10, x + 17, y + 10)
    g.fillStyle(jersey.helmet).fillCircle(x, y - 6, 8)
  }
  const x = menu ? 228 : sim.x
  const y = menu ? 282 : B.playerY
  const scale = menu ? 3.3 : 1
  if (menu) g.save().translateCanvas(x, y).scaleCanvas(scale, scale).translateCanvas(-x, -y)
  const skate = menu || reduced ? 0 : Math.round(Math.sin(sim.tick / 5) * 4)
  const leaning = menu ? 2 : sim.lean
  const grip = menu ? kit.grip : sim.grip
  const handling = stickHandling(menu ? 0 : sim.tick, grip, menu || reduced, fall)
  const puckX = x + handling.puckX
  const puckY = y + handling.puckY
  const bladeX = x + handling.stickX
  const bladeY = y + handling.stickY
  const gloveX = x + grip * (15 + handling.wrist * 2.7) + leaning
  const gloveY = y + handling.reach * 2.1
  if (!reduced && run.phase === 'playing') {
    for (let i = 0; i < 9; i++) {
      const px = ((i * 13 + sim.tick) % 37) - 18
      g.fillStyle(0xffffff, .8 - i * .06).fillCircle(x + px, y + 20 + i * 3, 2)
    }
  }
  if (models) {
    shadow(g, x, y, 48, 34)
    drawPuck(g, puckX, puckY, handling.spin, grip)
    if (menu) g.restore()
    return { x, y, scale, rotation: 0 }
  }
  g.fillStyle(black, .21).fillEllipse(x + 3, y + 10, 48, 36)
  const rotation = grip * fall * fall * (3 - 2 * fall) * 1.2
  if (fall) g.save().translateCanvas(x, y).rotateCanvas(rotation).translateCanvas(-x, -y)
  g.lineStyle(4, black).lineBetween(x - 10, y + 10, x - 14, y + 21 + skate).lineBetween(x + 10, y + 10, x + 14, y + 21 - skate)
  g.fillStyle(0x758697)
    .fillRoundedRect(x - 16, y + 21 + skate, 5, 4, 1)
    .fillRoundedRect(x + 12, y + 21 - skate, 5, 4, 1)
  g.fillStyle(homeJersey.accent).fillEllipse(x + leaning, y, 43, 30)
  g.fillStyle(homeJersey.cloth).fillEllipse(x + leaning, y - 1, 32, 26)
  g.fillStyle(homeJersey.stripe).fillEllipse(x + leaning, y + 8, 28, 4)
  const bladeTip = grip * (4 + handling.wrist * 1.2)
  g.lineStyle(4, 0x161c28).lineBetween(gloveX, gloveY, bladeX + bladeTip, bladeY + 3)
  g.lineStyle(4, 0x161c28).lineBetween(bladeX + bladeTip, bladeY + 3, bladeX - bladeTip, bladeY - 2)
  g.fillStyle(black).fillCircle(gloveX, gloveY, 6).fillCircle(x - grip * 14 + leaning, y - 3 + handling.reach, 6)
  g.fillStyle(skin[kit.look]).fillEllipse(x + leaning, y - 9, 17, 15)
  g.fillStyle(black).fillEllipse(x + leaning, y - 13, 19, 13)
  g.fillStyle(0xef5264).fillRect(x + leaning - 6, y - 16, 12, 2)
  if (kit.look % 2) g.fillStyle(0xffe6d9).fillRect(x + leaning - 2, y - 20, 4, 5)
  if (kit.look > 2) g.lineStyle(2, 0x9397ad).lineBetween(x + leaning - 6, y - 9, x + leaning + 6, y - 9)
  if (fall) g.restore()
  drawPuck(g, puckX, puckY, handling.spin, grip)
  if (menu) g.restore()
  return {
    x: x + (leaning * Math.cos(rotation) - 5 * Math.sin(rotation)) * scale + shift,
    y: y + (leaning * Math.sin(rotation) + 5 * Math.cos(rotation)) * scale,
    scale, rotation,
  }
}

function shadow(g: Phaser.GameObjects.Graphics, x: number, y: number, width: number, depth: number) {
  g.fillStyle(0x273b4d, .075).fillEllipse(x + 5, y + 11, width + 10, depth + 6)
  g.fillStyle(0x273b4d, .12).fillEllipse(x + 4, y + 10, width, depth)
  g.fillStyle(0x273b4d, .16).fillEllipse(x + 2, y + 9, width - 11, depth - 7)
}

function drawPuck(g: Phaser.GameObjects.Graphics, x: number, y: number, spin: number, grip: number) {
  g.fillStyle(0x111823).fillEllipse(x, y + .35, 7, 5.5)
  g.fillStyle(0x354250).fillEllipse(x, y - .55, 5.75, 3.2)
  const dx = Math.cos(spin) * 1.25 * grip
  const dy = Math.sin(spin) * 0.75
  g.lineStyle(.55, 0xc1cfdb, .8).lineBetween(x - dx, y - .55 - dy, x + dx, y - .55 + dy)
}
