import {
  AmbientLight, BoxGeometry, CanvasTexture, CapsuleGeometry, CylinderGeometry, DirectionalLight, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Scene,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, WebGLRenderer, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { awayJersey, homeJersey, type Jersey } from './jerseys.ts'
import { BALANCE as B } from './balance.ts'
import type { Kind } from './opponents.ts'
import { looks, type Player } from './players.ts'
import type { Run } from './run.ts'
import type { Simulation } from './simulation.ts'
import { stickHandling, type StickHandling } from './handling.ts'

const angle = Math.PI / 10
const cos = Math.cos(angle)
const sin = Math.sin(angle)
const sphere = new SphereGeometry(1, 20, 12)
const box = new BoxGeometry(1, 1, 1)
const roundedPanel = mergeVertices(new RoundedBoxGeometry(1, 1, 1, 1, .24))
const joint = new CylinderGeometry(1, 1, 1, 8)
const limbRadius = .24
const paddedLimb = new CapsuleGeometry(limbRadius, .76, 4, 16).scale(1 / limbRadius, 1, 1 / limbRadius)
const earRim = new TorusGeometry(1, .18, 8, 16)
const UP = new Vector3(0, 1, 0)
const materials = {
  boot: new MeshStandardMaterial({ color: 0x161b22, roughness: .43 }),
  rubber: new MeshStandardMaterial({ color: 0x272d36, roughness: .64 }),
  white: new MeshStandardMaterial({ color: 0xfff3e7, roughness: .75 }),
  steel: new MeshStandardMaterial({ color: 0xb9c9d6, roughness: .28, metalness: .48 }),
  carbon: new MeshStandardMaterial({ color: 0x242c38, roughness: .36, metalness: .12 }),
  grip: new MeshStandardMaterial({ color: 0xf1eddd, roughness: .89 }),
  visor: new MeshStandardMaterial({ color: 0xa2bfcd, roughness: .15, metalness: .34 }),
  vent: new MeshStandardMaterial({ color: 0x111823, roughness: .8 }),
  active: new MeshStandardMaterial({ color: 0xdc2a44, emissive: 0x5c0917, roughness: .62 }),
}
type Surface = MeshStandardMaterial | MeshBasicMaterial
type Gear = 'player' | Kind

function oval(parent: Group, material: Surface, x: number, y: number, z: number, w: number, h: number, depth: number) {
  const part = new Mesh(sphere, material)
  part.position.set(x, y, z)
  part.scale.set(w, h, depth)
  parent.add(part)
  return part
}
function panel(parent: Group, material: Surface, x: number, y: number, z: number, w: number, h: number, depth: number, geometry = roundedPanel) {
  const part = new Mesh(geometry, material)
  part.position.set(x, y, z)
  part.scale.set(w, h, depth)
  parent.add(part)
  return part
}

// Each rigid assembly can be drawn once per material. Joints stay independent.
function batchRigid(group: Group) {
  const byMaterial = new Map<Surface, Mesh[]>()
  group.updateMatrixWorld(true)
  group.traverse(object => {
    if (!(object instanceof Mesh)) return
    const material = object.material as Surface
    const pieces = byMaterial.get(material) ?? []
    pieces.push(object)
    byMaterial.set(material, pieces)
  })
  for (const [material, meshes] of byMaterial) {
    if (meshes.length < 2) continue
    const local = group.matrixWorld.clone().invert()
    const pieces = meshes.map(mesh => mesh.geometry.clone().applyMatrix4(local.clone().multiply(mesh.matrixWorld)))
    const geometry = mergeGeometries(pieces)
    for (const piece of pieces) piece.dispose()
    if (!geometry) continue
    for (const mesh of meshes) mesh.removeFromParent()
    group.add(new Mesh(geometry, material))
  }
}

class Link {
  mesh: Mesh
  private tangent = new Vector3()

  constructor(parent: Group, material: Surface, geometry: BufferGeometry = joint) {
    this.mesh = new Mesh(geometry, material)
    parent.add(this.mesh)
  }
  pose(a: Vector3, b: Vector3, radius: number) {
    this.tangent.subVectors(b, a)
    this.mesh.position.copy(a).lerp(b, .5)
    this.mesh.scale.set(radius, this.tangent.length(), radius)
    this.mesh.quaternion.setFromUnitVectors(UP, this.tangent.normalize())
  }
}

class Leg {
  private root = new Group()
  private shin: Link
  private thigh: Link
  private boot = new Group()
  private hip = new Vector3()
  private knee = new Vector3()
  private ankle = new Vector3()

  constructor(parent: Group, jersey: Surface, stripe: Surface) {
    parent.add(this.root)
    this.thigh = new Link(this.root, materials.rubber, paddedLimb)
    this.shin = new Link(this.root, jersey, paddedLimb)
    const cuff = new Group()
    this.boot.add(cuff)
    oval(cuff, stripe, 0, 3.8, 0, 3.8, 2.4, 3.3)
    oval(this.boot, materials.boot, 0, 2.6, -1.6, 3.6, 2.2, 6.4)
    panel(this.boot, materials.rubber, 0, 4.4, -2.2, 4.4, .55, 5.2)
    for (let lace = 0; lace < 4; lace++) {
      panel(this.boot, materials.white, 0, 4.72 - lace * .09, -.75 - lace * .95, 3.0, .28, .36)
        .rotation.y = lace % 2 ? .18 : -.18
    }
    panel(this.boot, materials.rubber, 0, 1.15, -3.1, 5.2, .6, 7.8)
    panel(this.boot, materials.steel, 0, 1.2, -4.7, 1.4, 1.2, 1.35)
    panel(this.boot, materials.steel, 0, .45, -1.4, .9, .8, 12.9)
    panel(this.boot, materials.steel, 0, 1.4, 1.3, 1.4, 1.1, 1.5)
    batchRigid(this.boot)
    this.root.add(this.boot)
  }

  update(side: number, stride: number) {
    this.hip.set(side * 5.5, 20, 4)
    this.knee.set(side * (7.5 + Math.max(0, stride) * .22), 11.5, 2 + stride * .54)
    this.ankle.set(side * (8.5 + Math.max(0, stride) * .4), 4, 8 + stride)
    this.thigh.pose(this.hip, this.knee, 4.3)
    this.shin.pose(this.knee, this.ankle, 3.2)
    this.boot.position.set(this.ankle.x, 0, this.ankle.z)
    this.boot.rotation.y = -side * (.2 + Math.abs(stride) * .015)
  }
}

class Arm {
  private upper: Link
  private sleeve: Link
  private glove = new Group()
  private cuff: Mesh
  private shoulder = new Vector3()
  private elbow = new Vector3()

  constructor(parent: Group, cloth: Surface, stripe: Surface) {
    this.upper = new Link(parent, cloth, paddedLimb)
    this.sleeve = new Link(parent, cloth, paddedLimb)
    oval(this.glove, materials.boot, 0, 0, 0, 3.5, 2.65, 4.2)
    for (let ridge = -1; ridge <= 1; ridge++) {
      oval(this.glove, materials.rubber, ridge * 1.7, 2.25, -.6, .76, .68, 2.15)
    }
    panel(this.glove, stripe, 0, 2.45, 1.75, 4.5, .45, .8)
    batchRigid(this.glove)
    parent.add(this.glove)
    this.cuff = oval(parent, stripe, 0, 0, 0, 3.6, 2.2, 2.5)
  }

  update(side: number, hand: Vector3, lean: number, wrist: number) {
    this.shoulder.set(side * 12 + lean * 2.5, 26, -.5)
    this.elbow.set(side * (14 + wrist * 1.75) + lean, 20 + wrist, hand.z * .4 + 3)
    this.upper.pose(this.shoulder, this.elbow, 4.3)
    this.sleeve.pose(this.elbow, hand, 3.2)
    this.glove.position.copy(hand)
    this.glove.rotation.set(wrist * .23, side * (.14 + wrist * .24), 0)
    this.cuff.position.copy(hand).lerp(this.elbow, .39)
  }
}

class Skater {
  root = new Group()
  private body = new Group()
  private torso = new Group()
  private legs: [Leg, Leg]
  private arms: [Arm, Arm]
  private shaft: Link
  private tape: Link
  private blade: Link
  private wrap: Link
  private tapeEnd = new Vector3()
  private skin: MeshStandardMaterial
  private badge: { canvas: HTMLCanvasElement; texture: CanvasTexture }
  private cloth: MeshStandardMaterial
  private accent: MeshStandardMaterial
  private stripe: MeshStandardMaterial
  private shell: MeshStandardMaterial
  private jersey?: Jersey
  private profile = ''
  private lower = new Vector3()
  private upper = new Vector3()
  private toe = new Vector3()
  private heel = new Vector3()

  constructor(gear: Gear) {
    const kit = gear === 'player' ? homeJersey : awayJersey(0, 0)
    const cloth = this.cloth = new MeshStandardMaterial({ color: kit.cloth, roughness: .82 })
    const accent = this.accent = new MeshStandardMaterial({ color: kit.accent, roughness: .65 })
    const stripe = this.stripe = new MeshStandardMaterial({ color: kit.stripe, roughness: .76 })
    const shell = this.shell = new MeshStandardMaterial({ color: kit.helmet, roughness: .25, metalness: .12 })
    this.skin = new MeshStandardMaterial({ color: 0xefb58e, roughness: .83 })
    this.root.add(this.body)
    this.body.add(this.torso)
    const bodyWidth = gear === 'wall' ? 14.7 : 12.8
    oval(this.torso, materials.rubber, 0, 19, 3.8, 9.5, 5.5, 7.2)
    oval(this.torso, cloth, 0, 24.5, 2.6, bodyWidth, 8, 9.7)
    for (const side of [-1, 1]) {
      oval(this.torso, accent, side * (bodyWidth - 2), 28.1, -.4, 5.4, 3.65, 5.0)
      oval(this.torso, cloth, side * (bodyWidth - 3.5), 27.1, 3.6, 4.9, 3, 5.1)
      panel(this.torso, stripe, side * (bodyWidth - 1.05), 31.4, -1.6, 2.6, .48, 4.2)
        .rotation.z = -side * .27
      panel(this.torso, accent, side * 8.4, 30.0, 9.4, 1.05, .6, 4.25)
        .rotation.z = -side * .26
      if (gear === 'player') {
        for (const [outward, z] of [[0, .35], [1.32, 1.12], [0, 1.86], [1.32, 2.64]]) {
          const tile = panel(this.torso, cloth, side * (11.85 + outward), 31.7 - outward * .24, z,
            1.03, .37, 1.02)
          tile.rotation.set(0, Math.PI / 4, -side * .3)
        }
      }
    }
    const back = oval(this.torso, cloth, 0, 27.8, 7.1, 10, 4.1, 7.2)
    back.rotation.x = .18
    panel(this.torso, accent, 0, 24.8, 11.4, 15, 2, .8).rotation.x = .3
    panel(this.torso, stripe, 0, 23, 12.0, 14, 1.2, .8).rotation.x = .3

    oval(this.torso, materials.white, 0, 30.4, -4.95, 4.8, 1.6, 4.0)
    oval(this.torso, materials.rubber, 0, 31.05, -5.0, 4.25, 1.6, 3.25)
    oval(this.torso, this.skin, 0, 32, -8.0, 5.6, 5.7, 5.6)
    oval(this.torso, shell, 0, 35.6, -7.3, 6.9, 5.6, 7.0)
    oval(this.torso, shell, 0, 32.5, -12.4, 6.25, 2.4, 3.15)
    oval(this.torso, materials.visor, 0, 31.7, -13.1, 5.65, .9, 2.6)
    oval(this.torso, accent, 0, 41.0, -7.0, gear === 'patrol' ? 2.2 : 1.0, .28, 4.4)
    for (const side of [-1, 1]) {
      const ear = new Mesh(earRim, materials.rubber)
      ear.position.set(side * 6.1, 33, -7.0)
      ear.rotation.y = Math.PI / 2
      ear.scale.setScalar(1.05)
      this.torso.add(ear)
      for (const z of [-8.5, -5.5]) {
        panel(this.torso, materials.vent, side * 3.1, 40.43, z, .78, .36, 1.8)
          .rotation.y = side * -.18
      }
      oval(this.torso, materials.steel, side * 5.75, 34.1, -11.2, .52, .58, .69)
      panel(this.torso, materials.rubber, side * 4.85, 31.6, -11.65, .71, .66, 4.45)
        .rotation.y = side * .25
    }

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    this.badge = { canvas, texture }
    const badge = panel(this.torso, new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
      0, 32.1, 8, 13, .03, 10.4, box)
    badge.rotation.x = .13

    batchRigid(this.torso)
    this.legs = [new Leg(this.body, cloth, accent), new Leg(this.body, cloth, accent)]
    this.arms = [new Arm(this.body, cloth, accent), new Arm(this.body, cloth, accent)]
    this.shaft = new Link(this.body, materials.carbon)
    this.tape = new Link(this.body, materials.grip)
    this.blade = new Link(this.body, materials.carbon)
    this.wrap = new Link(this.body, materials.grip)
  }

  setPlayer(kit: Player) {
    if (this.profile === kit.name + ':' + kit.number + ':' + kit.look) return
    this.profile = kit.name + ':' + kit.number + ':' + kit.look
    this.skin.color.set(looks[kit.look])
    const { canvas, texture } = this.badge
    const context = canvas.getContext('2d')!
    context.clearRect(0, 0, 96, 96)
    context.font = '900 63px system-ui'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.strokeStyle = '#510822'
    context.lineWidth = 9
    context.strokeText(String(kit.number), 48, 58, 88)
    context.fillStyle = '#fff8ec'
    context.fillText(String(kit.number), 48, 58, 88)
    context.font = '800 18px system-ui'
    context.fillText(homeJersey.mark, 48, 12)
    texture.needsUpdate = true
  }

  setOpponentJersey(kit: Jersey) {
    if (this.jersey === kit) return
    this.jersey = kit
    this.cloth.color.setHex(kit.cloth)
    this.accent.color.setHex(kit.accent)
    this.stripe.color.setHex(kit.stripe)
    this.shell.color.setHex(kit.helmet)
    const { canvas, texture } = this.badge
    const context = canvas.getContext('2d')!
    context.clearRect(0, 0, 96, 96)
    context.font = '950 27px system-ui'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = '#' + kit.accent.toString(16).padStart(6, '0')
    // Opponents face down the rink, so orient lettering for the overhead camera.
    context.save()
    context.translate(48, 48)
    context.rotate(Math.PI)
    context.fillText(kit.mark, 0, 0, 91)
    context.restore()
    texture.needsUpdate = true
  }

  pose(x: number, y: number, stickX: number, stickY: number, facing: number, side: number,
    scale: number, lean: number, stride: number, fall: number, active: boolean, handling?: StickHandling) {
    const focus = 25
    this.root.position.set(x - B.width / 2, 0, (y - B.height / 2 + focus * sin * scale) / cos)
    this.root.rotation.y = facing === 1 ? 0 : Math.PI
    this.root.scale.setScalar(scale)
    const wrist = handling?.wrist ?? 0
    const reach = handling?.reach ?? 0
    const tip = fall * fall * (3 - 2 * fall)
    this.body.rotation.set(tip * .18, 0, -side * tip * 1.36)
    this.body.position.y = tip * 13
    this.torso.rotation.set(reach * .035, lean * -.25 + side * wrist * .085, -lean * .39)
    this.torso.position.x = lean * 2.6
    this.legs[0].update(-1, -stride)
    this.legs[1].update(1, stride)
    const bladeDX = side * (3.25 + wrist * .75)
    const bladeDZ = 2.7 - wrist * 1.2
    const bladeX = (stickX - x) / scale * facing
    const bladeZ = ((stickY - y) / scale - (focus - 2.4) * sin) / cos * facing
    this.heel.set(bladeX + bladeDX, 2.65, bladeZ + bladeDZ)
    this.toe.set(bladeX - bladeDX, 2.15, bladeZ - bladeDZ)
    this.upper.set(-side * (9.6 - wrist * 2.2) + lean, 26.4 + reach * 2.15, 4.5 - wrist * 4.4)
    this.lower.copy(this.heel).lerp(this.upper, .55 + reach * .035)
    this.shaft.pose(this.heel, this.upper, 1.02)
    this.tapeEnd.copy(this.upper).lerp(this.lower, .38)
    this.tape.pose(this.upper, this.tapeEnd, 1.12)
    this.blade.mesh.material = active ? materials.active : materials.carbon
    this.blade.pose(this.heel, this.toe, 1.55)
    this.tapeEnd.copy(this.toe).lerp(this.heel, .26)
    this.wrap.pose(this.toe, this.tapeEnd, 1.61)
    this.arms[side > 0 ? 1 : 0].update(side, this.lower, lean, wrist)
    this.arms[side > 0 ? 0 : 1].update(-side, this.upper, lean, -wrist)
  }
}

export class Skaters3D {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new OrthographicCamera(-B.width / 2, B.width / 2, B.height / 2, -B.height / 2, 1, 2000)
  private skater = new Skater('player')
  private rivals: Record<Kind, Skater[]> = { wall: [], patrol: [], dash: [] }
  private lastSimulation?: Simulation
  private lastKit?: Player
  private lastFrame = ''
  ready = true

  constructor(rink: HTMLElement) {
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
    this.renderer.setSize(B.width, B.height, false)
    this.renderer.setClearColor(0, 0)
    this.renderer.domElement.className = 'skaters-3d'
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    this.renderer.domElement.addEventListener('webglcontextlost', event => {
      event.preventDefault()
      this.ready = false
      this.renderer.domElement.hidden = true
    })
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.ready = true
      this.lastFrame = ''
      this.renderer.domElement.hidden = false
    })
    this.camera.position.set(0, cos * 950, sin * 950)
    this.camera.lookAt(0, 0, 0)
    const key = new DirectionalLight(0xffebd8, 2.65)
    const rim = new DirectionalLight(0xb7d8ff, 1.75)
    key.position.set(-80, 110, -65)
    rim.position.set(90, 45, 98)
    this.scene.add(key, rim, new HemisphereLight(0xe4f1ff, 0x5a536d, 1.35), new AmbientLight(0xffeee7, .28), this.skater.root)
    rink.append(this.renderer.domElement)
  }

  draw(run: Run, kit: Player, reduced: boolean, enemies: Simulation['visible']) {
    const sim = run.simulation
    const frame = `${run.phase}:${sim.tick}:${run.phase === 'fall' ? run.remaining : 0}:${reduced}`
    if (frame === this.lastFrame && sim === this.lastSimulation && kit === this.lastKit) return
    this.lastSimulation = sim
    this.lastKit = kit
    this.lastFrame = frame
    const menu = run.phase === 'menu'
    const fall = run.phase === 'fall' ? (32 - run.remaining) / 32 : Number(run.phase === 'result')
    const shift = reduced ? 0 : Math.round(Math.sin(fall * 29) * (1 - fall) * 5)
    const scale = menu ? 3.3 : 1
    const x = (menu ? 228 : sim.x) + shift
    const y = menu ? 282 : B.playerY
    const side = menu ? kit.grip : sim.grip
    this.skater.setPlayer(kit)
    const handling = stickHandling(menu ? 0 : sim.tick, side, menu || reduced, fall)
    this.skater.pose(x, y, x + handling.stickX * scale, y + handling.stickY * scale, 1, side,
      scale, menu ? .1 : sim.lean / B.strafe, menu || reduced ? 0 : Math.sin(sim.tick / 5) * 6.2, fall, false, handling)

    const count: Record<Kind, number> = { wall: 0, patrol: 0, dash: 0 }
    for (const enemy of enemies) {
      if (menu || enemy.y < -50 || enemy.y > 770) continue
      const models = this.rivals[enemy.kind]
      const index = count[enemy.kind]++
      if (!models[index]) {
        models[index] = new Skater(enemy.kind)
        this.scene.add(models[index].root)
      }
      const rival = models[index]
      rival.root.visible = true
      rival.setOpponentJersey(awayJersey(sim.seed, enemy.id))
      rival.pose(enemy.x + shift, enemy.y, enemy.stickX + shift, enemy.stickY, -1,
        enemy.stickX > enemy.x ? -1 : 1, 1, enemy.warning ? -.26 : 0,
        reduced || enemy.kind === 'wall' ? 0 : Math.sin(sim.tick / 6 + enemy.x) * 4.6, 0, enemy.active)
    }
    for (const kind of ['wall', 'patrol', 'dash'] as const) {
      for (let i = count[kind]; i < this.rivals[kind].length; i++) this.rivals[kind][i].root.visible = false
    }
    this.renderer.render(this.scene, this.camera)
  }
}
