import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}

export async function serveStatic(
  request: IncomingMessage, response: ServerResponse, path: string, directory: string,
) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false
  let relative: string
  try { relative = path === '/' ? '/index.html' : decodeURIComponent(path) }
  catch { return false }
  const base = resolve(directory)
  const filename = resolve(base, '.' + relative)
  if (!filename.startsWith(base + sep)) return false
  const content = await readFile(filename).catch(() => null)
  if (!content) return false
  response.writeHead(200, {
    'Content-Type': types[extname(filename)] ?? 'application/octet-stream',
    'Cache-Control': relative.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  })
  response.end(request.method === 'HEAD' ? undefined : content)
  return true
}
