import { randomInt, randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { BALANCE as B } from '../src/balance.ts'
import { cleanName, snapshot, type Player } from '../src/players.ts'
import { MAX_RECORD_BYTES, recording, replay } from '../src/replay.ts'
import { database } from './database.ts'
import { authorize, exchange, hash, token, type TelegramConfig } from './telegram.ts'
import { ranking } from './ranking.ts'
import { serveStatic } from './static.ts'

export interface Config {
  origin: string
  filename: string
  staticDir?: string
  telegram?: TelegramConfig
}
const LOGIN_MS = 7 * 86400_000
const FLOW_MS = 10 * 60_000
const RUN_MS = 45 * 60_000
const MAX_QUEUE = 24
const ids = /^[a-f0-9-]{36}$/
const randomToken = /^[\w-]{43}$/
class HttpError extends Error {
  code: number
  constructor(code: number, message: string) { super(message); this.code = code }
}

function json(response: ServerResponse, code: number, body: unknown) {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}
async function body(request: IncomingMessage, limit: number) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw new HttpError(415, 'json_required')
  if (Number(request.headers['content-length']) > limit) throw new HttpError(413, 'record_too_large')
  const parts: Buffer[] = []
  let size = 0
  // Exceeding the limit closes the connection via the request iterator.
  for await (const part of request) {
    size += part.length
    if (size > limit) throw new HttpError(413, 'record_too_large')
    parts.push(part)
  }
  try {
    const value = JSON.parse(Buffer.concat(parts).toString('utf8'))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  } catch { /* Invalid JSON is handled below. */ }
  throw new HttpError(400, 'invalid_json')
}
function cookieValue(request: IncomingMessage, key: string) {
  return request.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(key + '='))?.slice(key.length + 1) ?? ''
}
function redirect(response: ServerResponse, location: string, cookies: string[] = []) {
  response.writeHead(303, { Location: location, 'Set-Cookie': cookies, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  response.end()
}

export function application(config: Config, telegramRequest = fetch) {
  const db = database(config.filename)
  const secure = config.origin.startsWith('https:')
  const cookie = (key: string, value: string, age: number) =>
    `${key}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age / 1000}${secure ? '; Secure' : ''}`
  const rates = new Map<string, { count: number; minute: number }>()
  let lastCleanup = 0
  let draining = false
  let closed = false

  function throttle(key: string, limit: number, now: number) {
    const minute = Math.floor(now / 60_000)
    if (minute !== lastCleanup) {
      for (const [id, info] of rates) if (info.minute !== minute) rates.delete(id)
      db.prepare('DELETE FROM logins WHERE expires <= ?').run(now)
      db.prepare('DELETE FROM auth_flows WHERE expires <= ?').run(now)
      db.prepare("DELETE FROM runs WHERE expires <= ? AND status IN ('open','rejected')").run(now)
      lastCleanup = minute
    }
    const current = rates.get(key)
    if (!current && rates.size >= 10000) throw new HttpError(429, 'rate_limited')
    const entry = current ?? { minute, count: 0 }
    rates.set(key, entry)
    if (++entry.count > limit) throw new HttpError(429, 'rate_limited')
  }

  function flush() {
    if (draining || closed) return
    draining = true
    setImmediate(function next() {
      if (closed) return
      const row = db.prepare("SELECT id, seed, player, payload, version FROM runs WHERE status = 'checking' ORDER BY created LIMIT 1").get()
      if (!row) { draining = false; return }
      const record = recording(JSON.parse(String(row.payload)))
      const player = JSON.parse(String(row.player)) as Player
      const result = record && player && row.version === B.version ? replay(Number(row.seed), player.grip, record) : null
      db.exec('BEGIN IMMEDIATE')
      try {
        if (result) db.prepare('INSERT INTO results VALUES (?, ?, ?, ?, ?)').run(row.id!, result.ticks, result.points, result.distance, Date.now())
        db.prepare('UPDATE runs SET status = ?, payload = NULL WHERE id = ?').run(result ? 'confirmed' : 'rejected', row.id!)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        draining = false
        console.error('Result verification persistence failed', error)
        return
      }
      setImmediate(next)
    })
  }
  flush()

  async function handle(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'same-origin')
    const url = new URL(request.url ?? '/', config.origin)
    const path = url.pathname
    const get = request.method === 'GET'
    const post = request.method === 'POST'
    if (!path.startsWith('/api/')) {
      if (!config.staticDir || !await serveStatic(request, response, path, config.staticDir)) {
        throw new HttpError(404, 'not_found')
      }
      return
    }
    const now = Date.now()
    const ip = request.socket.remoteAddress ?? 'unknown'
    throttle('ip:' + ip, 240, now)
    if (post && request.headers.origin !== config.origin) throw new HttpError(403, 'origin_mismatch')

    const session = cookieValue(request, 'av_session')
    const user = randomToken.test(session) ? db.prepare(`SELECT u.id, u.nickname, u.hidden FROM logins l JOIN users u ON u.id = l.user_id WHERE l.token = ? AND l.expires > ?`).get(hash(session), now) : undefined
    const owner = Number(user?.id ?? 0)
    if (get && path === '/api/account') return json(response, 200, {
      telegram: Boolean(config.telegram),
      user: user ? { nickname: user.nickname, hidden: Boolean(user.hidden) } : null,
    })

    if (get && path === '/api/auth/telegram') {
      if (!config.telegram) throw new HttpError(503, 'telegram_unavailable')
      throttle('login:' + ip, 30, now)
      const state = token(), nonce = token(), verifier = token()
      const previous = cookieValue(request, 'av_flow')
      if (randomToken.test(previous)) db.prepare('DELETE FROM auth_flows WHERE state = ?').run(hash(previous))
      db.prepare('INSERT INTO auth_flows VALUES (?, ?, ?, ?)').run(hash(state), verifier, nonce, now + FLOW_MS)
      return redirect(response, authorize(config.telegram, state, nonce, verifier), [cookie('av_flow', state, FLOW_MS)])
    }
    if (get && path === '/api/auth/callback') {
      const expected = cookieValue(request, 'av_flow')
      const state = url.searchParams.get('state')
      const code = url.searchParams.get('code')
      const clearFlow = cookie('av_flow', '', 0)
      if (!config.telegram || !code || code.length > 2048 || !randomToken.test(expected) || state !== expected) {
        return redirect(response, '/?login=failed', [clearFlow])
      }
      const flow = db.prepare('DELETE FROM auth_flows WHERE state = ? AND expires > ? RETURNING verifier, nonce').get(hash(expected), now)
      if (!flow) return redirect(response, '/?login=failed', [clearFlow])
      let sub: string
      try {
        sub = await exchange(config.telegram, code, String(flow.verifier), String(flow.nonce), telegramRequest)
      } catch {
        return redirect(response, '/?login=failed', [clearFlow])
      }
      db.prepare('INSERT OR IGNORE INTO users (telegram_sub) VALUES (?)').run(sub)
      const account = db.prepare('SELECT id FROM users WHERE telegram_sub = ?').get(sub)!
      if (session) db.prepare('DELETE FROM logins WHERE token = ?').run(hash(session))
      const newSession = token()
      db.prepare('INSERT INTO logins VALUES (?, ?, ?)').run(hash(newSession), account.id!, now + LOGIN_MS)
      return redirect(response, '/?login=ok', [clearFlow, cookie('av_session', newSession, LOGIN_MS)])
    }

    if (get && path === '/api/ranking') {
      const version = url.searchParams.get('version') ?? B.version
      if (version.length > 32 || !db.prepare('SELECT 1 FROM rules WHERE version = ?').get(version)) throw new HttpError(404, 'unknown_version')
      return json(response, 200, ranking(db, version, owner))
    }

    if (!owner) throw new HttpError(401, 'sign_in_required')
    if (post && path === '/api/logout') {
      db.prepare('DELETE FROM logins WHERE token = ?').run(hash(session))
      response.setHeader('Set-Cookie', cookie('av_session', '', 0))
      return json(response, 200, { ok: true })
    }
    if (post && path === '/api/nickname') {
      const nickname = cleanName((await body(request, 1024)).nickname, 24)
      if (!nickname) throw new HttpError(422, 'invalid_nickname')
      db.prepare('UPDATE users SET nickname = ? WHERE id = ?').run(nickname, owner)
      return json(response, 200, { nickname })
    }
    if (post && path === '/api/runs') {
      throttle('start:' + owner, 12, now)
      if (!user?.nickname || user.hidden) throw new HttpError(422, 'nickname_required')
      const data = await body(request, 4096)
      const player = snapshot(data.player)
      if (!player) throw new HttpError(422, 'invalid_player')
      if (data.version !== B.version) throw new HttpError(409, 'version_mismatch')
      const id = randomUUID()
      const seed = randomInt(0, 0x100000000)
      db.prepare('INSERT INTO runs (id, user_id, version, seed, player, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(id, owner, B.version, seed, JSON.stringify(player), now, now + RUN_MS)
      return json(response, 201, { id, seed, version: B.version })
    }
    const id = path.startsWith('/api/runs/') ? path.slice('/api/runs/'.length) : ''
    if (!ids.test(id)) throw new HttpError(404, 'not_found')
    const run = db.prepare('SELECT status, digest, created, expires, version FROM runs WHERE id = ? AND user_id = ?')
    if (!run.get(id, owner)) throw new HttpError(404, 'not_found')
    if (get) return json(response, 200, { status: run.get(id, owner)!.status })
    if (!post) throw new HttpError(405, 'method_not_allowed')

    throttle('submit:' + owner, 12, now)
    const record = recording(await body(request, MAX_RECORD_BYTES))
    if (!record) throw new HttpError(422, 'invalid_record')
    const payload = JSON.stringify(record)
    const digest = hash(payload)
    const current = run.get(id, owner)!
    if (current.status !== 'open') {
      if (digest !== current.digest) throw new HttpError(409, 'already_submitted')
      return json(response, 200, { status: current.status })
    }
    if (now >= Number(current.expires) || current.version !== B.version) throw new HttpError(409, 'session_expired')
    const minMs = 3000 + record.ticks / B.hz * 1000 + record.pauses.length * 2000
    if (now - Number(current.created) + 350 < minMs) throw new HttpError(422, 'invalid_elapsed_time')
    const pending = Number(db.prepare("SELECT COUNT(*) AS n FROM runs WHERE status = 'checking'").get()!.n)
    if (pending >= MAX_QUEUE) throw new HttpError(503, 'verification_busy')
    db.prepare("UPDATE runs SET status = 'checking', digest = ?, payload = ? WHERE id = ? AND status = 'open'")
      .run(digest, payload, id)
    flush()
    return json(response, 202, { status: 'checking' })
  }

  const server = createServer({ requestTimeout: 12000, headersTimeout: 9000 }, (request, response) => {
    void handle(request, response).catch(error => {
      if (response.destroyed || response.headersSent) return
      if (!(error instanceof HttpError)) console.error('Request failed', error)
      json(response, error instanceof HttpError ? error.code : 500,
        { error: error instanceof HttpError ? error.message : 'server_error' })
    })
  })
  server.on('close', () => { closed = true; db.close() })
  return { server, db }
}
