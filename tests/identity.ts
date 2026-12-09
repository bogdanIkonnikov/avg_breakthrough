import { generateKeyPairSync, sign } from 'node:crypto'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
export const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256', use: 'sig' }
export function identity(sub: string, nonce: string, overrides: Record<string, unknown> = {}) {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const claims = { sub, nonce, aud: '12345', iss: 'https://oauth.telegram.org', iat: now, exp: now + 60, ...overrides }
  const input = part({ alg: 'RS256', kid: 'fixture' }) + '.' + part(claims)
  return input + '.' + sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')
}
