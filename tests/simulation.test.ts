import test from 'node:test'
import assert from 'node:assert/strict'
import { BALANCE as B } from '../src/balance.ts'
import { FixedClock } from '../src/clock.ts'
import { random, Simulation } from '../src/simulation.ts'

test('normalized inputs replay across render rates; bounds and puck offset hold', () => {
  const draw = random(1024)
  const actions = Array.from({ length: 600 }, () => draw(3) * 5 - 5)
  function play(fps: number) {
    const run = new Simulation(1024)
    const clock = new FixedClock()
    for (let frame = 0; frame < fps * 10; frame++) {
      clock.advance(1000 / fps, () => run.step(actions[run.tick]))
    }
    return run
  }
  assert.ok(play(30).tick >= 400)
  assert.equal(JSON.stringify(play(30)), JSON.stringify(play(144)))
  const run = new Simulation(1)
  for (let i = 0; i < 100; i++) run.step(500)
  assert.equal(run.x, B.right)
  assert.ok(Math.abs(run.puck.x - B.right) <= B.puckX)
})

import { Run } from '../src/run.ts'

test('countdown, pause, loss and ten clean restarts', () => {
  const run = new Run()
  for (let i = 0; i < 10; i++) {
    run.start(8)
    for (let frame = 0; frame < 180; frame++) run.step(0)
    assert.equal(run.simulation.tick, 0)
    assert.equal(run.simulation.opponents.length, 0)
    for (let frame = 0; frame < 62; frame++) run.step(0)
    assert.equal(run.simulation.points, 10)
    run.pause()
    run.step(5)
    assert.equal(run.simulation.tick, 62)
    run.resume()
    for (let frame = 0; frame < 550; frame++) run.step(0)
    assert.equal(run.phase, 'result')
    assert.equal(run.simulation.loss, 'body')
    const tick = run.simulation.tick
    run.step(5)
    assert.equal(run.simulation.tick, tick)
  }
})

test('the opponent can steal the moving puck before body contact', () => {
  const run = new Simulation(1, -1)
  for (let i = 0; i < 500; i++) run.step(i < 3 ? 5 : 0)
  assert.equal(run.loss, 'puck')
})

import { CHUNK, Course, FIRST_CHUNK, safeTransition, speedAt, witnessX } from '../src/course.ts'

test('both grips follow generated routes over 32 seeds and maximum speed', () => {
  let fallbackCount = 0
  const types = new Set<string>()
  let packed = 0
  for (let seed = 0; seed < 32; seed++) {
    const reference = new Course(seed)
    const duplicate = new Course(seed)
    for (let index = 0; index < 70; index++) {
      const first = reference.generate(index * 170)
      assert.deepEqual(first, duplicate.generate(index * 170))
      if (first.fallback) {
        fallbackCount++
        if (!first.specs.length) assert.equal(first.to, first.from)
      }
      assert.equal(first.start, FIRST_CHUNK + CHUNK * index)
      if (first.specs.length >= 3) packed++
      for (const spec of first.specs) types.add(spec.kind)
    }
    for (const grip of [-1, 1] as const) {
      const run = new Simulation(seed, grip)
      const guide = new Course(seed)
      let segment = guide.generate(1)
      // Generate at the same tick as the runtime lookahead.
      const segments = new Map<number, typeof segment>()
      const course = new Course(seed)
      for (let i = 0; i < 8000; i++) {
        const distance = run.distance + speedAt(i)
        if (course.next < distance + B.playerY + 45) {
          const next = course.generate(i + 1)
          segments.set(next.start, next)
        }
        const start = FIRST_CHUNK + CHUNK * Math.floor((distance - FIRST_CHUNK) / CHUNK)
        segment = segments.get(start) ?? segment
        const target = distance < FIRST_CHUNK ? B.width / 2 : witnessX(segment.from, segment.to, distance, segment.start)
        run.step(target - run.x)
        assert.equal(run.loss, null, `seed=${seed} grip=${grip} tick=${i}`)
      }
    }
  }
  assert.ok(fallbackCount > 0)
  assert.ok(packed > 32 * 70 * 0.7)
  assert.deepEqual([...types].sort(), ['dash', 'patrol', 'wall'])
})

test('unsafe obstacles are rejected and a close pass pays once', () => {
  const start = FIRST_CHUNK
  const obstacle = { id: 0, at: start + 360, kind: 'wall', side: 1, x: 210 } as const
  assert.equal(safeTransition([obstacle], start, 210, 210), false)
  assert.equal(safeTransition([], start, 210, 210), true)
  const run = new Simulation(0)
  for (let i = 0; i < 500; i++) run.step(i < 8 ? -5 : 0)
  assert.equal(run.loss, null)
  assert.equal(run.bonus, 25)
})

import { catalog, cleanName, defaultPlayer, snapshot } from '../src/players.ts'
import { stickHandling } from '../src/handling.ts'
import { puckOffset, strokeAt } from '../src/puck.ts'

test('only club players are selectable and snapshots use catalog data', () => {
  assert.ok(catalog.some(player => player.id === defaultPlayer.id))
  assert.equal(catalog.length, 5)
  assert.equal(new Set(catalog.map(player => player.number)).size, 5)
  assert.equal(snapshot({ id: 'guest' }), null)
  assert.equal(snapshot({ id: 'custom', name: 'Ястреб', number: 10, grip: -1, look: 0 }), null)
  assert.equal(cleanName('  Ястреб  ', 24), 'Ястреб')
  assert.equal(cleanName('x'.repeat(25), 24), null)
  assert.equal(cleanName('x\u202ey', 24), null)
  assert.equal(snapshot({ id: catalog[0].id, number: 99 })?.number, catalog[0].number)
})

test('blade contacts match both grips while the puck travels horizontally at 2.5 taps per second', () => {
  const sim = new Simulation(1, 1)
  let deepestSeparation = 0
  let previousStickX = stickHandling(0, 1, false, 0).stickX
  for (let tick = 0; tick <= B.puckStroke * 2; tick++) {
    const right = stickHandling(tick, 1, false, 0)
    const left = stickHandling(tick, -1, false, 0)
    const puck = puckOffset(tick, 1)
    assert.equal(right.puckX, -left.puckX)
    assert.equal(right.puckY, -B.puckY)
    assert.equal(right.stickY, left.stickY)
    assert.equal(right.puckY, left.puckY)
    assert.deepEqual(sim.puck, { x: sim.x + puck.x, y: B.playerY + puck.y })
    assert.deepEqual([right.puckX, right.puckY], [puck.x, puck.y])
    const gap = Math.hypot(right.puckX - right.stickX, right.puckY - right.stickY)
    assert.equal(right.stickX, -left.stickX)
    const stroke = strokeAt(tick, 1)
    if (tick > 0) {
      const previousStroke = strokeAt(tick - 1, 1)
      assert.ok((right.stickX - previousStickX) * previousStroke.side < 0)
    }
    previousStickX = right.stickX
    if (stroke.contact) {
      if (stroke.side === 1) {
        assert.equal(right.puckX, right.stickX)
        assert.equal(left.puckX, left.stickX)
        assert.ok(right.puckY > right.stickY)
      } else {
        assert.ok(right.puckX > right.stickX)
        assert.ok(left.puckX < left.stickX)
        assert.equal(right.puckY, right.stickY)
      }
      assert.ok(gap < 5)
    }
    deepestSeparation = Math.max(deepestSeparation, gap)
    sim.step(0)
  }
  assert.equal(B.hz / B.puckStroke, 2.5)
  assert.equal(puckOffset(0, 1).x, B.puckX)
  assert.equal(puckOffset(B.puckStroke, 1).x, -B.puckX)
  assert.ok(deepestSeparation > 4 && deepestSeparation < 8)
  assert.equal(stickHandling(17, -1, true, 0).puckX, stickHandling(17, -1, false, 0).puckX)
  const lost = stickHandling(19, 1, false, 1)
  const held = stickHandling(19, 1, false, 0)
  assert.ok(lost.puckY < held.puckY - 20)
})

import { awayJersey, homeJersey } from '../src/jerseys.ts'

test('opponents keep a seeded away uniform and use all six colourways', () => {
  const sequence = (seed: number) => Array.from({ length: 64 }, (_, id) => awayJersey(seed, id))
  assert.deepEqual(sequence(0), sequence(0))
  assert.notDeepEqual(sequence(0), sequence(1))
  assert.equal(new Set(sequence(0).map(jersey => jersey.mark)).size, 6)
  assert.ok(sequence(0).every(jersey => jersey.cloth > 0xe00000 && jersey.cloth !== homeJersey.cloth))
})
