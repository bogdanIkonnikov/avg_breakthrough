import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium, devices } from 'playwright'
import { BALANCE } from '../src/balance.ts'

const output = 'docs/screenshots'
await mkdir(output, { recursive: true })
const vite = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
const address = vite.httpServer.address()
const browser = await chromium.launch({ channel: 'chrome' })
const url = process.env.BROWSER_URL ?? `http://127.0.0.1:${address.port}`
const errors = []
const attach = (page) => page.on('pageerror', error => errors.push(error.message))
const visible = (page, selector) => page.locator(selector).waitFor({ state: 'visible' })
const playerX = async (page, rightEdge = 392) => {
  const shot = await page.locator('#rink').screenshot()
  return page.evaluate(async ({ base64, rightEdge }) => {
    const frame = new Image()
    frame.src = 'data:image/png;base64,' + base64
    await frame.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 420
    canvas.height = 720
    const context = canvas.getContext('2d')
    context.drawImage(frame, 0, 0, 420, 720)
    const sampleWidth = rightEdge - 28
    const { data } = context.getImageData(28, 524, sampleWidth, 26)
    const reds = []
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
      if (r > 85 && r > g * 1.65 && r > b * 1.31) reds.push((i / 4) % sampleWidth + 28)
    }
    if (!reds.length) throw new Error('Skater jersey was not visible')
    return reds.reduce((sum, x) => sum + x, 0) / reds.length
  }, { base64: shot.toString('base64'), rightEdge })
}

const puckSweep = page => page.evaluate(puckY => new Promise(resolve => {
  const rink = document.querySelector('#rink canvas:not(.skaters-3d)')
  const context = rink.getContext('2d')
  const start = performance.now()
  let low = Infinity
  let high = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  const sampleTop = puckY - 8
  function frame(now) {
    const { data } = context.getImageData(175, sampleTop, 71, 16)
    let sum = 0
    let sumY = 0
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 65 && data[i + 1] < 80 && data[i + 2] < 100) {
        sum += (i / 4) % 71 + 175
        sumY += Math.floor(i / 4 / 71) + sampleTop
        count++
      }
    }
    if (count) {
      low = Math.min(sum / count, low)
      high = Math.max(sum / count, high)
      minY = Math.min(sumY / count, minY)
      maxY = Math.max(sumY / count, maxY)
    }
    if (now - start < 775) requestAnimationFrame(frame)
    else resolve(low < 190 && high > 230 && maxY - minY < 2)
  }
  requestAnimationFrame(frame)
}), BALANCE.playerY - BALANCE.puckY)


try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  attach(page)
  const bytes = []
  const measure = response => {
    if (response.status() === 200 && (/\.(css|js)$/.test(response.url()) || response.url() === url + '/')) bytes.push(response.body().then(body => body.length))
  }
  page.on('response', measure)
  await page.addInitScript(() => {
    window.canSendResult = true
    Object.defineProperty(navigator, 'canShare', { value: data => window.canSendResult && data.files?.[0]?.type === 'image/png' })
    Object.defineProperty(navigator, 'share', { value: async data => {
      const file = data.files[0]
      window.sharedResult = { text: data.text, file: file.name, size: file.size }
    } })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copiedResult = value } } })
    const resume = AudioContext.prototype.resume
    AudioContext.prototype.resume = function () {
      return resume.call(this).then(() => { window.audioStarted = this.state === 'running' })
    }
  })
  await page.goto(url)
  await visible(page, '#start')
  await visible(page, '.skaters-3d')
  await page.waitForFunction(() => {
    const backdrop = document.querySelector('#arena-backdrop')
    const bounds = backdrop.getBoundingClientRect()
    return backdrop.width >= bounds.width && backdrop.getContext('2d').getImageData(20, 20, 1, 1).data[3] === 255
  })
  await page.screenshot({ path: output + '/01-start.png' })
  page.off('response', measure)
  const load = (await Promise.all(bytes)).reduce((total, size) => total + size, 0)
  assert.ok(load < 5_000_000)
  assert.match(await page.locator('.record').innerText(), /Личный рекорд/)
  assert.equal(await page.getByText(/рейтинг|общем топе/i).count(), 0)
  assert.equal(await page.getByText('Омск · Хоккейная аркада').count(), 0)
  await page.locator('#catalog').click()
  await page.getByRole('heading', { name: 'Хоккеисты «Авангарда»' }).waitFor()
  assert.equal(await page.locator('[data-player]').count(), 5)
  assert.equal(await page.getByText(/Состав проверен|Создать себя|Игрок Авангарда/).count(), 0)
  await page.locator('[data-player=leivo]').click()

  assert.equal(await page.locator('#sound, #effects').count(), 0)
  await page.locator('#start').click()
  await visible(page, '#pause')
  await page.waitForFunction(() => window.audioStarted === true)
  assert.match(await page.locator('.hud').innerText(), /Время на льду[\s\S]*Очки/)
  assert.match(await page.locator('#hint').innerText(), /стрелками/)
  assert.ok(await puckSweep(page))
  await page.keyboard.down('ArrowLeft')
  await page.waitForTimeout(300)
  await page.keyboard.up('ArrowLeft')
  assert.ok(await playerX(page) < 190)
  const before = await playerX(page)
  const box = await page.locator('#rink').boundingBox()
  await page.mouse.move(box.x + box.width * .4, box.y + box.height * .45)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * .4 + 44, box.y + box.height * .45)
  await page.waitForTimeout(280)
  await page.mouse.up()
  assert.ok(await playerX(page) > before + 18)
  await page.keyboard.down('ArrowLeft')
  await page.waitForTimeout(520)
  await page.keyboard.up('ArrowLeft')
  await page.waitForFunction(() => Number(document.querySelector('#time')?.textContent?.split(' ')[0].replace(',', '.')) >= 5.85)
  await page.screenshot({ path: output + '/02-play.png' })
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await visible(page, '#resume')
  await page.setViewportSize({ width: 1100, height: 850 })
  await page.evaluate(() => Reflect.deleteProperty(document, 'hidden'))
  await page.locator('#resume').click()
  await visible(page, '#pause')
  const fps = await page.evaluate(() => new Promise(resolve => {
    let count = 0
    const start = performance.now()
    const frame = now => {
      if (now - start >= 1000) resolve(count * 1000 / (now - start))
      else { count++; requestAnimationFrame(frame) }
    }
    requestAnimationFrame(frame)
  }))
  await page.locator('#pause').click()
  await page.locator('#start').dblclick()
  await visible(page, '#pause')
  await page.locator('#card').waitFor({ timeout: 12000 })
  await page.getByRole('heading', { name: 'Забег окончен' }).waitFor()
  assert.equal(await page.getByText(/рейтинг|общем топе/i).count(), 0)
  await page.screenshot({ path: output + '/03-result.png' })
  await page.getByRole('button', { name: 'Поделиться результатом' }).click()
  await page.waitForFunction(() => window.sharedResult)
  const shared = await page.evaluate(() => window.sharedResult)
  assert.equal(shared.file, 'avangard-result.png')
  assert.ok(shared.size > 100)
  assert.match(shared.text, /Авангард: Прорыв/)
  assert.match(shared.text, / с на льду · [\d,]+ м · \d+ очк\./)
  assert.match(shared.text, /Джошуа Ливо/)
  await page.evaluate(() => { window.canSendResult = false })
  await page.locator('#card').click()
  await visible(page, '.share-dialog[open]')
  await page.locator('#copy-result').click()
  assert.equal(await page.evaluate(() => window.copiedResult), shared.text)
  const downloaded = page.waitForEvent('download')
  await page.locator('#download-card').click()
  const file = await downloaded
  assert.equal(file.suggestedFilename(), 'avangard-result.png')
  assert.equal((await readFile(await file.path())).subarray(1, 4).toString(), 'PNG')
  await page.evaluate(() => { URL.createObjectURL = () => { throw new Error('forced failure') } })
  await page.locator('#download-card').click()
  assert.match(await page.locator('#card-status').textContent(), /Не удалось/)
  await page.reload()
  await visible(page, '#start')
  assert.equal(await page.locator('#sound, #effects').count(), 0)
  assert.match(await page.locator('#personal-best').textContent(), / с/)
  await page.evaluate(version => localStorage.setItem('avangard:best:' + version, '{broken'), BALANCE.version)
  await page.reload()
  await visible(page, '#start')
  assert.equal(await page.locator('#personal-best').textContent(), '—')

  const phone = await browser.newPage({ ...devices['Pixel 7'] })
  attach(phone)
  await phone.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('disabled') } })
  })
  await phone.goto(url)
  await phone.locator('#catalog').tap()
  await phone.locator('[data-player=okulov]').tap()
  await phone.locator('#start').tap()
  await visible(phone, '#pause')
  assert.match(await phone.locator('#hint').innerText(), /пальцем/)
  assert.ok(await puckSweep(phone))
  const field = await phone.locator('#rink').boundingBox()
  const client = await phone.context().newCDPSession(phone)
  const x = Math.round(field.x + field.width * .6)
  const y = Math.round(field.y + field.height * .6)
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] })
  await phone.waitForTimeout(160)
  assert.ok(Math.abs(await playerX(phone) - 210) < 10)
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 76, y, id: 1 }, { x: x + 20, y, id: 2 }] })
  await phone.waitForTimeout(330)
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  assert.ok(await playerX(phone, 172) < 168)
  const held = await playerX(phone, 172)
  await phone.waitForTimeout(160)
  assert.ok(Math.abs(await playerX(phone, 172) - held) < 6)
  await phone.locator('#pause').tap()
  await visible(phone, '#resume')
  const fallback = await browser.newPage()
  await fallback.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(type, ...options) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...options)
    }
  })
  await fallback.goto(url)
  await visible(fallback, '#start')
  assert.equal(await fallback.locator('.skaters-3d').count(), 0)
  assert.ok(await fallback.locator('#rink canvas').isVisible())
  await fallback.close()
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ chrome: browser.version(), desktopFps: Math.round(fps), initialBytes: load, emulation: 'Pixel 7 / Chromium touch' }))
} finally {
  await browser.close()
  await new Promise(resolve => vite.httpServer.close(resolve))
}
