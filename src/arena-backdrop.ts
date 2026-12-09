import { random } from './math.ts'

type Ink = CanvasRenderingContext2D
type Point = readonly [number, number]
const inkColors = ['#653241', '#8e233d', '#a33247', '#252832', '#3a3b46', '#48313b', '#68616b', '#a38a83']
const fanSkin = ['#c19c86', '#896955', '#cfaaa0', '#6f4a45', '#a68068']

function polygon(g: Ink, points: readonly Point[], color: string | CanvasGradient) {
  g.fillStyle = color
  g.beginPath()
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y))
  g.closePath()
  g.fill()
}
function line(g: Ink, points: readonly Point[], color: string, width = 1) {
  g.strokeStyle = color
  g.lineWidth = width
  g.beginPath()
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y))
  g.stroke()
}
function circle(g: Ink, x: number, y: number, radius: number, color: string) {
  g.fillStyle = color
  g.beginPath()
  g.arc(x, y, radius, 0, Math.PI * 2)
  g.fill()
}
function band(g: Ink, x: number, y: number, width: number, height: number, shade: string | CanvasGradient) {
  g.fillStyle = shade
  g.fillRect(x, y, width, height)
}

function stands(g: Ink, width: number, height: number, right: boolean) {
  if (width < 85) return
  const rng = random(right ? 1999 : 1950)
  const rake = height * .062
  const gap = height * .035
  const top = height * .231
  for (let row = 0; row < 13; row++) {
    const y = top + row * gap
    const bands = g.createLinearGradient(0, y - rake, width, y + gap)
    bands.addColorStop(0, row % 2 ? '#231322' : '#2c1a28')
    bands.addColorStop(1, row % 2 ? '#202731' : '#242b35')
    polygon(g, [[0, y], [width, y - rake], [width, y - rake + gap], [0, y + gap]], bands)
    line(g, [[0, y + gap - 1], [width, y - rake + gap - 1]], '#0b0e16', 3)
    line(g, [[0, y + gap + 1], [width, y - rake + gap + 1]], '#694351', 1)
    const size = 1.65 + row * .14
    for (let x = 4; x < width; x += 8 + rng(7)) {
      if (Math.abs(x / width - .79) < .032 || rng(10) < 2) continue
      const ry = y - rake * x / width + gap * .57 + rng(5)
      const suit = inkColors[rng(inkColors.length)]
      band(g, x - size, ry + size, size * 2 + 2.5, size * 1.8, '#11141d')
      polygon(g, [[x - size - 1, ry + size * .7], [x, ry], [x + size + 2, ry + size * .65], [x + size + 1, ry + size * 2.4], [x - size - .4, ry + size * 2.4]], suit)
      circle(g, x, ry - size * .55, size * .68, fanSkin[rng(fanSkin.length)])
      if (rng(8) === 0) line(g, [[x - size - 1, ry + 1], [x + size + .5, ry + 1]], '#f0d7cd', .7)
      if (rng(27) === 0) {
        const mast = rng(8) + 10
        line(g, [[x + 2, ry], [x + 3, ry - mast]], '#ac9092', .8)
        polygon(g, [[x + 3, ry - mast], [x + 15, ry - mast - 2], [x + 12, ry - mast + 6], [x + 3, ry - mast + 7]], rng(2) ? '#b12848' : '#b4adad')
      }
    }
  }
  const aisle = width * .79
  polygon(g, [[aisle - 5, top - rake * .79], [aisle + 4, top - rake * .79], [aisle + 13, top + 13 * gap - rake * .79], [aisle - 15, top + 13 * gap - rake * .79]], '#171821')
  for (let row = 0; row < 13; row++) {
    const y = top + row * gap - rake * .79
    line(g, [[aisle - 5 - row * .72, y], [aisle + 4 + row * .68, y]], '#a87161', 1)
  }
  line(g, [[0, top + 13 * gap], [width, top + 13 * gap - rake]], '#93566b', 2)
}

function structuralBeams(g: Ink, width: number, height: number, rink: number) {
  const lip = (width - rink) / 2
  for (const sign of [-1, 1]) {
    const edge = width / 2 + sign * rink / 2
    const outside = width / 2 + sign * width / 2
    for (let row = 0; row < 3; row++) {
      const y = height * (.05 + row * .052)
      const upper = y + height * .06
      line(g, [[outside, y], [edge, upper]], '#66505a', row === 0 ? 2 : 1)
      line(g, [[outside, y + 8], [edge, upper + 9]], '#322832', 2)
      const step = Math.max(12, lip / 10)
      for (let x = 0; x + step < lip; x += step) {
        line(g, [[outside - sign * x, y + x / lip * (upper - y)], [outside - sign * (x + step), y + (x + step) / lip * (upper - y) + 8]], '#7b5b65')
      }
    }
    const x = edge + sign * Math.min(115, lip * .32)
    const y = height * .128
    const glow = g.createRadialGradient(x, y, 2, x, y, height * .21)
    glow.addColorStop(0, '#fff2d880')
    glow.addColorStop(.21, '#d79da94c')
    glow.addColorStop(1, '#e4889b00')
    g.fillStyle = glow
    g.fillRect(Math.min(outside, edge), 0, lip, height * .39)
    for (let lamp = -5; lamp <= 5; lamp++) {
      circle(g, x + lamp * 6.2, y + lamp * sign * .46, 1.85, '#ffedcf')
    }
    line(g, [[edge + sign * 11, height * .219], [edge + sign * 11, height]], '#b78c984a', 1)
  }
}

function label(g: Ink, value: string, x: number, y: number, size: number, color: string, weight = 750) {
  g.font = `${weight} ${size}px system-ui, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.fillText(value, x, y)
}

function scarf(g: Ink, x: number, y: number, width: number, right: boolean) {
  if (width < 175) return
  const depth = Math.min(112, width * .29)
  const half = width / 2
  const trimmed = half - 11
  g.save()
  g.translate(x, y)
  g.rotate(right ? .072 : -.072)
  line(g, [[-half - 20, -depth * .47], [half + 20, -depth * .47]], '#b78d95', 2)
  for (const end of [-1, 1]) line(g, [[end * trimmed, -depth * .68], [end * trimmed, -depth * .38]], '#dbc1b9', 2)
  const cloth = g.createLinearGradient(0, -depth / 2, 0, depth / 2)
  cloth.addColorStop(0, '#c02e4d')
  cloth.addColorStop(.5, '#a71937')
  cloth.addColorStop(1, '#7b132e')
  g.shadowColor = '#08070f'
  g.shadowBlur = 21
  g.shadowOffsetY = 12
  polygon(g, [[-half, -depth / 2], [half, -depth / 2], [half - 3, depth * .44], [0, depth / 2], [-half + 2, depth * .44]], cloth)
  g.shadowColor = 'transparent'
  for (const side of [-1, 1]) {
    band(g, side * trimmed - 3, -depth / 2, 6, depth * .93, '#efdfce')
    band(g, side * (trimmed - 7) - 1.5, -depth / 2, 3, depth * .95, '#281824')
  }
  for (let i = -half + 3; i < half; i += 4) {
    line(g, [[i, depth * .43], [i + (i % 3), depth * .52 + Math.abs(i % 5)]], '#b53652', 1)
    line(g, [[i, -depth * .41], [i + 1, -depth * .37]], '#f2b5ae', .5)
  }
  for (let i = -5; i <= 5; i++) {
    line(g, [[-trimmed + 4, i * depth * .084 + 1], [0, i * depth * .084 + 3], [trimmed - 4, i * depth * .084 + 1]], '#ffc5b01b', .8)
  }
  const size = Math.min(37, width / (right ? 11.6 : 6.8))
  label(g, right ? 'ВПЕРЁД, ЯСТРЕБЫ!' : 'АВАНГАРД', 0, -depth * .09, size, '#fff4df', 950)
  if (!right) label(g, 'ОМСК', 0, depth * .26, Math.max(10, size * .37), '#fbd0c8', 800)
  g.restore()
}

function gate(g: Ink) {
  const stone = '#887175', edge = '#c39989', inset = '#282631'
  const columns = [[-53, 14], [-36, 11], [25, 11], [39, 14]]
  polygon(g, [[-56, -67], [56, -67], [56, 1], [-56, 1]], stone)
  polygon(g, [[-62, -68], [-52, -75], [-43, -76], [-39, -87], [39, -87], [43, -76], [52, -75], [62, -68]], '#ad8380')
  polygon(g, [[-43, -88], [0, -108], [43, -88]], '#bc9b91')
  line(g, [[-58, -67], [58, -67]], '#dbad99', 3)
  for (const [x, w] of columns) {
    band(g, x, -60, w, 62, edge)
    band(g, x + w - 3, -59, 3, 60, '#5e454e')
    band(g, x - 1, -65, w + 2, 4, '#a98782')
  }
  for (const side of [-1, 1]) band(g, side * 41 - 2, -54, 4, 22, '#735862')
  g.fillStyle = inset
  g.beginPath()
  g.moveTo(-20, 1)
  g.lineTo(-20, -37)
  g.bezierCurveTo(-20, -68, 20, -68, 20, -37)
  g.lineTo(20, 1)
  g.closePath()
  g.fill()
  g.strokeStyle = '#d5a28f'
  g.lineWidth = 3
  g.stroke()
  line(g, [[-56, -5], [-22, -5]], '#be8c7d', 2)
  line(g, [[22, -5], [56, -5]], '#be8c7d', 2)
}

function cathedral(g: Ink) {
  for (const [x, roof, w] of [[-45, -62, 16], [44, -62, 16], [-23, -83, 13], [22, -83, 13], [0, -110, 22]]) {
    band(g, x - w / 2, roof, w, -roof, '#ac7268')
    band(g, x - w / 2 + 3, roof, 2.3, -roof, '#d39880')
    band(g, x - 1.75, roof + 10, 3.5, 9.5, '#312d3a')
    g.fillStyle = x === 0 ? '#d5a877' : '#758e9c'
    g.beginPath()
    g.moveTo(x - w * .63, roof)
    g.bezierCurveTo(x - w * .8, roof - 9, x - w * .32, roof - 12, x, roof - 21)
    g.bezierCurveTo(x + w * .33, roof - 12, x + w * .8, roof - 9, x + w * .64, roof)
    g.closePath()
    g.fill()
    line(g, [[x, roof - 20], [x, roof - 30]], '#d8b48c', 1.25)
    line(g, [[x - 3, roof - 26], [x + 3, roof - 26]], '#d8b48c', 1)
  }
  polygon(g, [[-59, 0], [-59, -35], [-38, -43], [-21, -35], [0, -47], [22, -35], [41, -43], [59, -35], [59, 0]], '#bb7e70')
  line(g, [[-59, -35], [-38, -43], [-21, -35], [0, -47], [22, -35], [41, -43], [59, -35]], '#e1a98a', 2.2)
  for (const x of [-43, -24, 24, 43]) {
    g.fillStyle = '#503e48'
    g.beginPath()
    g.roundRect(x - 2.6, -23, 5.2, 13, [3, 3, 0, 0])
    g.fill()
  }
  g.fillStyle = '#3e343e'
  g.beginPath()
  g.roundRect(-5, -22, 10, 23, [5, 5, 0, 0])
  g.fill()
}

function riverside(g: Ink, x: number, end: number, height: number, right: boolean) {
  const width = end - x
  if (width < 160) return
  const y = height * .865
  const rng = random(right ? 17 : 90)
  const river = g.createLinearGradient(0, y - 70, 0, height)
  river.addColorStop(0, '#43556820')
  river.addColorStop(.6, '#52667852')
  river.addColorStop(1, '#1a1b29')
  band(g, x, y - 75, width, height - y + 75, river)
  for (let i = x; i < end; i += 7 + rng(15)) {
    const top = y - (9 + rng(35))
    if (i > x + width * .27 && i < x + width * .74) continue
    band(g, i, top, Math.min(end - i, 8 + rng(12)), y - top + 1, rng(2) ? '#382c3b' : '#403945')
    if (rng(3) === 0) circle(g, i + 2, top + 6, .7, '#caa688')
  }
  line(g, [[x, y + 1], [end, y + 1]], '#a28890', 1.25)
  line(g, [[x, y + 5], [end, y + 5]], '#9a6777', .8)
  const objectScale = Math.min(1.09, width / 285, height / 850)
  g.save()
  g.translate(x + width * .5, y)
  g.scale(objectScale, objectScale)
  if (right) cathedral(g)
  else gate(g)
  g.restore()
  for (let i = 0; i < 38; i++) {
    const px = x + rng(Math.floor(width))
    const py = y + 8 + rng(Math.floor(height - y))
    line(g, [[px, py], [Math.min(end, px + 9 + rng(42)), py]], i % 4 === 0 ? '#d6a5a765' : '#789bb336', i % 3 ? 1 : .65)
  }
  if (!right && width >= 240) label(g, 'Иртыш', x + width * .17, height * .928, 11, '#bdd6e3aa', 650)
  band(g, x, height - 31, width, 31, '#10121bd9')
  label(g, right ? 'УСПЕНСКИЙ СОБОР' : 'ТАРСКИЕ ВОРОТА', x + width / 2, height - 16, Math.min(12, width * .061), '#e2c7c3', 750)
}

function draw(g: Ink, width: number, height: number, rink: number) {
  const flank = (width - rink) / 2
  const base = g.createLinearGradient(0, 0, width, height)
  base.addColorStop(0, '#391827')
  base.addColorStop(.5, '#131720')
  base.addColorStop(1, '#321824')
  band(g, 0, 0, width, height, base)
  if (flank < 85) return

  stands(g, flank, height, false)
  g.save()
  g.translate(width, 0)
  g.scale(-1, 1)
  stands(g, flank, height, true)
  g.restore()
  structuralBeams(g, width, height, rink)

  scarf(g, flank * .48, height * .448, Math.min(382, flank * .78), false)
  scarf(g, width - flank * .48, height * .448, Math.min(382, flank * .78), true)
  riverside(g, 0, flank, height, false)
  riverside(g, width - flank, width, height, true)

  const edge = g.createRadialGradient(width / 2, height * .5, Math.min(width, height) * .32, width / 2, height * .5, width * .65)
  edge.addColorStop(0, '#0f121900')
  edge.addColorStop(1, '#090d1760')
  band(g, 0, 0, width, height, edge)
}

export function mountBackdrop(canvas: HTMLCanvasElement, rink: HTMLElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  let pending = 0
  const repaint = () => {
    pending = 0
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    const dpi = Math.min(devicePixelRatio || 1, 1.8)
    canvas.width = Math.round(width * dpi)
    canvas.height = Math.round(height * dpi)
    context.setTransform(dpi, 0, 0, dpi, 0, 0)
    draw(context, width, height, rink.getBoundingClientRect().width)
  }
  const invalidate = () => { if (!pending) pending = requestAnimationFrame(repaint) }
  const resize = new ResizeObserver(invalidate)
  resize.observe(canvas)
  resize.observe(rink)
  invalidate()
}
