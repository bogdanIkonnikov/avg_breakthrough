import { BALANCE as B } from './balance.ts'
import { normalize } from './simulation.ts'

export class Controls {
  private keys = new Set<string>()
  private drag: { id: number; last: number; target: number } | null = null

  constructor(element: HTMLElement, x: () => number) {
    addEventListener('keydown', (event) => {
      if (/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test((event.target as HTMLElement)?.tagName)) return
      if (!['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(event.code)) return
      event.preventDefault()
      this.keys.add(event.code)
    })
    addEventListener('keyup', (event) => this.keys.delete(event.code))
    addEventListener('blur', () => this.reset())
    element.addEventListener('pointerdown', (event) => {
      if (this.drag || event.button !== 0) return
      element.setPointerCapture(event.pointerId)
      this.drag = { id: event.pointerId, last: event.clientX, target: x() }
    })
    element.addEventListener('pointermove', (event) => {
      if (this.drag?.id !== event.pointerId) return
      const scale = B.width / element.getBoundingClientRect().width
      this.drag.target = Math.max(B.left, Math.min(B.right, this.drag.target + (event.clientX - this.drag.last) * scale))
      this.drag.last = event.clientX
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, (event) => {
        if (this.drag?.id === (event as PointerEvent).pointerId) this.drag = null
      })
    }
  }

  reset() { this.keys.clear(); this.drag = null }
  axis(x: number) {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA')
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD')
    return this.drag ? normalize(this.drag.target - x) : (Number(right) - Number(left)) * B.strafe
  }
}
