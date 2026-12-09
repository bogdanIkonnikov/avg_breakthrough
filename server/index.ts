import { createServer } from 'node:http'
import { serveStatic } from './static.ts'

const port = Number(process.env.PORT ?? 8787)
const host = process.env.HOST ?? '127.0.0.1'
const origin = new URL(process.env.PUBLIC_ORIGIN ?? `http://localhost:${port}`).origin
const server = createServer(async (request, response) => {
  const url = URL.parse(request.url ?? '/', origin)
  if (url && !url.pathname.startsWith('/api/') && await serveStatic(request, response, url.pathname, 'dist')) return
  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  response.end('Страница не найдена')
})
server.listen(port, host, () => { console.log(`Авангард: прорыв · ${origin}`) })
