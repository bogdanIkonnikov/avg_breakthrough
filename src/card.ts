import { seconds } from './persistence.ts'
import type { Simulation } from './simulation.ts'

export async function createCard(run: Simulation, playerName: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 720
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Canvas unavailable')
  g.fillStyle = '#17171d'
  g.fillRect(0, 0, 1080, 720)
  g.fillStyle = '#bd1835'
  g.fillRect(0, 0, 1080, 14)
  g.fillRect(0, 576, 1080, 144)
  g.fillStyle = '#fff'
  g.font = 'bold 28px system-ui'
  g.fillText('ОМСК  /  ХОККЕЙНЫЙ ЗАБЕГ', 72, 90)
  g.font = '900 84px system-ui'
  g.fillText('АВАНГАРД', 68, 208)
  g.fillText('ПРОРЫВ', 68, 300)
  g.font = 'bold 28px system-ui'
  g.fillText(playerName, 72, 361, 920)
  g.font = '800 105px system-ui'
  g.fillText(seconds(run.tick) + ' с', 72, 515)
  g.font = 'bold 38px system-ui'
  g.fillText(run.points + ' очков', 72, 662)
  g.fillText((run.distance / 10).toFixed(1).replace('.', ',') + ' м', 550, 662)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(value => value ? resolve(value) : reject(new Error('PNG unavailable')), 'image/png')
  })
  return new File([blob], 'avangard-result.png', { type: 'image/png' })
}

export function saveCard(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.download = file.name
  link.href = url
  document.body.append(link)
  try { link.click() } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
}
