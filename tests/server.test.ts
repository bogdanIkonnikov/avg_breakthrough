import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyIdentity } from '../server/telegram.ts'
import { database } from '../server/database.ts'
import { ranking } from '../server/ranking.ts'
import { defaultPlayer } from '../src/players.ts'
import { Run } from '../src/run.ts'
import { recording, replay } from '../src/replay.ts'
import { BALANCE as B } from '../src/balance.ts'
import { identity, jwk } from './identity.ts'

test('Telegram verification validates RSA signature, issuer, audience, freshness and nonce', () => {
  const now = Math.floor(Date.now() / 1000)
  const verify = (jwt: string, nonce = 'one-time') => verifyIdentity(jwt, [jwk], '12345', nonce, now)
  const signed = identity('123', 'one-time')
  assert.equal(verify(signed), '123')
  assert.throws(() => verify(signed, 'different'))
  const parts = signed.split('.')
  parts[1] = Buffer.from('{"sub":"123"}').toString('base64url')
  assert.throws(() => verify(parts.join('.')))
  for (const claims of [{ exp: now - 1 }, { aud: 'another' }, { iss: 'https://example.test' }, { iat: now + 300 }]) {
    assert.throws(() => verify(identity('123', 'one-time', claims)))
  }
})

test('compressed replay reproduces player position over pause and rejects invalid traces', () => {
  for (const grip of [-1, 1] as const) {
    const run = new Run()
    run.start(3028, grip)
    for (let i = 0; i < 180; i++) run.step(0)
    for (let i = 0; i < 60; i++) run.step(i === 2 ? 3 : i === 3 ? -3 : 0)
    run.pause()
    run.resume()
    for (let i = 0; i < 590; i++) run.step(0)
    const { tick, points, distance, loss } = run.simulation
    const record = recording({ ticks: tick, points, actions: run.actions, pauses: run.pauses })!
    assert.ok(record)
    assert.deepEqual(replay(3028, grip, record), { ticks: tick, points, distance, loss })
    assert.equal(replay(3028, grip, { ...record, points: points + 25 }), null)
    assert.equal(replay(3028, grip, { ...record, ticks: tick + 1 }), null)
    assert.equal(recording({ ...record, actions: [[0, 6]] }), null)
    assert.equal(recording({ ...record, actions: [[1, 2], [1, 3]] }), null)
    assert.equal(recording({ ...record, actions: [[tick, 5]] }), null)
    assert.equal(recording({ ...record, pauses: [tick] }), null)
  }
})

test('ranking selects top 100 and own place with tie breaks, one best and snapshots per version', () => {
  const db = database(':memory:')
  const current = B.version
  db.prepare('INSERT INTO rules VALUES (?)').run('older')
  const player = { ...defaultPlayer, id: 'custom', name: 'Исходный', number: 10 }
  function result(id: string, user: number, version: string, ticks: number, points: number, time: number, character = player, status = 'confirmed') {
    db.prepare('INSERT INTO runs (id,user_id,version,seed,player,created,expires,status) VALUES (?, ?, ?, 1, ?, 0, 1, ?)')
      .run(id, user, version, JSON.stringify(character), status)
    db.prepare('INSERT INTO results VALUES (?, ?, ?, 1, ?)').run(id, ticks, points, time)
  }
  for (let id = 1; id <= 102; id++) {
    db.prepare('INSERT INTO users (id,telegram_sub,nickname) VALUES (?, ?, ?)').run(id, String(id), 'Псевдоним ' + id)
    result('run-' + id, id, current, 1000 - id, 100, id)
  }
  result('earlier', 2, current, 999, 100, 0)
  result('later', 3, current, 999, 100, 12)
  result('points', 4, current, 999, 125, 22)
  result('worse-character', 2, current, 950, 100, 4, { ...player, name: 'Новый' })
  result('rejected', 3, current, 4000, 100, 0, player, 'rejected')
  result('other-rules', 102, 'older', 1500, 100, 0)
  db.prepare('UPDATE users SET hidden=1 WHERE id=2').run()
  const board = ranking(db, current, 102)
  assert.equal(board.top.length, 100)
  assert.equal(board.own?.place, 102)
  assert.deepEqual(board.top.slice(0, 4).map(row => row.nickname), ['Псевдоним 4', 'Имя скрыто', 'Псевдоним 1', 'Псевдоним 3'])
  assert.equal(board.top[1].player.name, 'Исходный')
  assert.equal(ranking(db, 'older', 102).own?.place, 1)
  db.close()
})

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('SQLite migrates a fresh file and preserves data on reopening', () => {
  const temp = mkdtempSync(join(tmpdir(), 'avangard-test-'))
  const filename = join(temp, 'db.sqlite')
  try {
    let db = database(filename)
    db.prepare('INSERT INTO users (telegram_sub,nickname) VALUES (?, ?)').run('12345', 'Омск')
    db.close()
    db = database(filename)
    assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, 1)
    assert.equal(db.prepare('SELECT nickname FROM users WHERE telegram_sub = ?').get('12345')?.nickname, 'Омск')
    db.close()
  } finally { rmSync(temp, { recursive: true, force: true }) }
})
