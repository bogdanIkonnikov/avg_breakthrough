import { createPublicKey, createHash, randomBytes, verify, type JsonWebKey } from 'node:crypto'

const origin = 'https://oauth.telegram.org'
type Key = JsonWebKey & { kid?: string; alg?: string; use?: string }
export interface TelegramConfig { clientId: string; clientSecret: string; redirect: string }

export const token = () => randomBytes(32).toString('base64url')
export const hash = (value: string) => createHash('sha256').update(value).digest('hex')

export function authorize(config: TelegramConfig, state: string, nonce: string, verifier: string) {
  const url = new URL('/auth', origin)
  url.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirect, response_type: 'code', scope: 'openid',
    state, nonce, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  }).toString()
  return url.toString()
}

export function verifyIdentity(jwt: string, keys: Key[], client: string, nonce: string, now: number) {
  const parts = jwt.split('.')
  if (jwt.length > 16_384 || parts.length !== 3 || parts.some(part => !/^[\w-]+$/.test(part))) throw new Error('Malformed token')
  const [header, claims, signature] = parts
  const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
  const { alg, kid } = decode(header)
  const key = keys.find(candidate => candidate.kid === kid && candidate.kty === 'RSA' &&
    (!candidate.alg || candidate.alg === 'RS256') && (!candidate.use || candidate.use === 'sig'))
  if (alg !== 'RS256' || typeof kid !== 'string' || !key ||
      !verify('RSA-SHA256', Buffer.from(header + '.' + claims), createPublicKey({ key, format: 'jwk' }), Buffer.from(signature, 'base64url'))) {
    throw new Error('Invalid Telegram signature')
  }
  const payload = decode(claims)
  const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
  if (payload.iss !== origin || !audience.includes(client) ||
      ((audience.length > 1 || payload.azp !== undefined) && payload.azp !== client) ||
      payload.nonce !== nonce || typeof payload.sub !== 'string' || !/^\d{1,32}$/.test(payload.sub) ||
      !Number.isInteger(payload.exp) || payload.exp <= now ||
      !Number.isInteger(payload.iat) || payload.iat > now + 60 || payload.iat < now - 600) {
    throw new Error('Invalid Telegram claims')
  }
  return payload.sub as string
}

export async function exchange(config: TelegramConfig, code: string, verifier: string, nonce: string, request = fetch) {
  const response = await request(origin + '/token', {
    method: 'POST',
    headers: {
      authorization: 'Basic ' + Buffer.from(config.clientId + ':' + config.clientSecret).toString('base64'),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId,
      code, redirect_uri: config.redirect, code_verifier: verifier }),
    signal: AbortSignal.timeout(6000),
  })
  if (!response.ok) throw new Error('Telegram exchange failed')
  const { id_token: jwt } = await response.json() as { id_token?: string }
  if (typeof jwt !== 'string') throw new Error('Missing id token')
  const keyResponse = await request(origin + '/.well-known/jwks.json', { signal: AbortSignal.timeout(6000) })
  if (!keyResponse.ok) throw new Error('Telegram keys unavailable')
  const { keys } = await keyResponse.json() as { keys: Key[] }
  return verifyIdentity(jwt, keys, config.clientId, nonce, Math.floor(Date.now() / 1000))
}
