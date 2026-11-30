import * as THREE from 'three'
import { registerScene } from './scene'
import { fitText } from './textTexture'
import { ThreeScene, clamp01, easeInOut, span } from './threeBase'

const FIRE_COUNT = 220
const SMOKE_COUNT = 1500
const NAME_W = 512
const NAME_H = 192
/** World size of the floating name. */
const NAME_WORLD_W = 4.6
const NAME_CENTER = new THREE.Vector3(0, 3.4, 1.4)

/** Picks `count` random points that fall on opaque pixels, as fractions of the canvas (0..1). */
export function sampleTextPoints(canvas: HTMLCanvasElement, count: number): { x: number; y: number }[] {
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const lit: number[] = []
  for (let i = 0; i < width * height; i++) if (data[i * 4 + 3] > 128) lit.push(i)
  if (lit.length === 0) return []
  const points: { x: number; y: number }[] = []
  for (let n = 0; n < count; n++) {
    const index = lit[Math.floor(Math.random() * lit.length)]
    points.push({ x: ((index % width) + Math.random()) / width, y: (Math.floor(index / width) + Math.random()) / height })
  }
  return points
}

function drawSmokeText(text: string, fontFamily: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = NAME_W
  canvas.height = NAME_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const basePx = 120
  ctx.font = `bold ${basePx}px ${fontFamily}`
  const { lines, fontScale } = fitText(text, NAME_W - 40, (s) => ctx.measureText(s).width)
  const px = basePx * fontScale
  ctx.font = `bold ${px}px ${fontFamily}`
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lineHeight = px * 1.1
  const top = NAME_H / 2 - ((lines.length - 1) * lineHeight) / 2
  lines.forEach((line, i) => ctx.fillText(line, NAME_W / 2, top + i * lineHeight))
  return canvas
}

function softSprite(inner: string, outer: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, inner)
    gradient.addColorStop(1, outer)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)
  }
  return new THREE.CanvasTexture(canvas)
}

function brickTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#2a1d17'
    ctx.fillRect(0, 0, 256, 256)
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 5; col++) {
        const x = col * 56 - (row % 2 ? 28 : 0)
        const shade = 70 + Math.floor(Math.random() * 40)
        ctx.fillStyle = `rgb(${shade + 40}, ${shade}, ${shade - 20})`
        ctx.fillRect(x + 2, row * 32 + 2, 52, 28)
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 2.4)
  return texture
}

/** A crackling hearth. Names rise out of the smoke and gather into letters. */
export class FireplaceScene extends ThreeScene {
  private fire!: THREE.Points
  private fireVel = new Float32Array(FIRE_COUNT * 3)
  private fireLife = new Float32Array(FIRE_COUNT)
  private smoke!: THREE.Points
  private smokeStart = new Float32Array(SMOKE_COUNT * 3)
  private smokeTarget = new Float32Array(SMOKE_COUNT * 3)
  private smokeDelay = new Float32Array(SMOKE_COUNT)
  private smokeSeed = new Float32Array(SMOKE_COUNT)
  private light!: THREE.PointLight

  protected build(): void {
    this.camera.position.set(0, 2.4, 7.5)
    this.camera.lookAt(0, 2.2, 0)
    this.scene.add(new THREE.AmbientLight(0x553322, 0.9))

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(11, 7.5, 0.4),
      new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 1 }),
    )
    wall.position.set(0, 3.2, -1.7)
    this.scene.add(wall)

    const opening = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.7, 0.2), new THREE.MeshBasicMaterial({ color: 0x0a0503 }))
    opening.position.set(0, 1.35, -1.45)
    this.scene.add(opening)

    const mantel = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.35, 1),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(this.theme.colors.danger), roughness: 0.7 }),
    )
    mantel.position.set(0, 2.85, -1.2)
    this.scene.add(mantel)

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshStandardMaterial({ color: 0x1a0f0a }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0, 1)
    this.scene.add(floor)

    const logMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2412, roughness: 1 })
    for (const angle of [0.35, -0.35]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 12), logMaterial)
      log.rotation.z = Math.PI / 2
      log.rotation.y = angle
      log.position.set(0, 0.22, -1.1)
      this.scene.add(log)
    }

    this.light = new THREE.PointLight(0xff8a3d, 70, 18)
    this.light.position.set(0, 1.0, -0.4)
    this.scene.add(this.light)

    this.buildFire()
    this.buildSmoke()
    this.addSnow(120)
  }

  private buildFire(): void {
    const positions = new Float32Array(FIRE_COUNT * 3)
    const colors = new Float32Array(FIRE_COUNT * 3)
    for (let i = 0; i < FIRE_COUNT; i++) this.respawnFire(i, positions, true)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.fire = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.75,
        map: softSprite('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.scene.add(this.fire)
  }

  private respawnFire(i: number, positions: Float32Array, scatter = false): void {
    positions[i * 3] = (Math.random() - 0.5) * 1.6
    positions[i * 3 + 1] = 0.25 + (scatter ? Math.random() * 1.2 : 0)
    positions[i * 3 + 2] = -1.15 + (Math.random() - 0.5) * 0.4
    this.fireVel[i * 3] = (Math.random() - 0.5) * 0.25
    this.fireVel[i * 3 + 1] = 0.9 + Math.random() * 1.1
    this.fireVel[i * 3 + 2] = 0
    this.fireLife[i] = scatter ? Math.random() : 1
  }

  private buildSmoke(): void {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOKE_COUNT * 3), 3))
    this.smoke = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.17,
        map: softSprite('rgba(235,235,235,0.95)', 'rgba(200,200,200,0)'),
        transparent: true,
        depthWrite: false,
        opacity: 0,
      }),
    )
    this.smoke.visible = false
    this.smoke.frustumCulled = false
    this.scene.add(this.smoke)
  }

  protected onRevealStart(_giver: string, receiver: string): void {
    const points = sampleTextPoints(drawSmokeText(receiver, this.theme.fontFamily), SMOKE_COUNT)
    const worldH = NAME_WORLD_W * (NAME_H / NAME_W)
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const p = points[i] ?? { x: 0.5, y: 0.5 }
      this.smokeTarget[i * 3] = NAME_CENTER.x + (p.x - 0.5) * NAME_WORLD_W
      this.smokeTarget[i * 3 + 1] = NAME_CENTER.y - (p.y - 0.5) * worldH
      this.smokeTarget[i * 3 + 2] = NAME_CENTER.z
      this.smokeStart[i * 3] = (Math.random() - 0.5) * 1.6
      this.smokeStart[i * 3 + 1] = 0.9 + Math.random() * 0.8
      this.smokeStart[i * 3 + 2] = -1.1 + Math.random() * 0.3
      this.smokeDelay[i] = Math.random() * 1400
      this.smokeSeed[i] = Math.random() * 6.28
    }
    this.smoke.visible = points.length > 0
  }

  protected onRevealEnd(): void {
    this.smoke.visible = false
    ;(this.smoke.material as THREE.PointsMaterial).opacity = 0
  }

  protected tick(dt: number, revealT: number): void {
    this.updateFire(dt)
    if (revealT >= 0) this.updateSmoke(revealT)
  }

  private updateFire(dt: number): void {
    const pos = this.fire.geometry.getAttribute('position') as THREE.BufferAttribute
    const col = this.fire.geometry.getAttribute('color') as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    for (let i = 0; i < FIRE_COUNT; i++) {
      this.fireLife[i] -= dt * (0.7 + (i % 5) * 0.1)
      if (this.fireLife[i] <= 0) this.respawnFire(i, arr)
      arr[i * 3] += (this.fireVel[i * 3] + Math.sin(this.fireLife[i] * 9 + i) * 0.25) * dt
      arr[i * 3 + 1] += this.fireVel[i * 3 + 1] * dt
      const life = clamp01(this.fireLife[i])
      col.setXYZ(i, life * 1.0, life * life * 0.55, life * life * life * 0.15)
    }
    pos.needsUpdate = true
    col.needsUpdate = true
    this.light.intensity = 60 + Math.random() * 25
  }

  private updateSmoke(t: number): void {
    const attr = this.smoke.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const disperse = span(t, 7200, 9000)
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const delay = this.smokeDelay[i]
      const gather = easeInOut(span(t, 1500 + delay, 4600 + delay))
      const seed = this.smokeSeed[i]
      const sway = (1 - gather) * 0.6 + 0.012
      for (let axis = 0; axis < 3; axis++) {
        const k = i * 3 + axis
        const wobble = Math.sin(t / (300 + axis * 70) + seed * (axis + 1)) * sway * (axis === 2 ? 0.4 : 1)
        arr[k] = this.smokeStart[k] * (1 - gather) + this.smokeTarget[k] * gather + wobble
      }
      arr[i * 3 + 1] += disperse * disperse * 3
      arr[i * 3] += (seed - 3.14) * 0.3 * disperse
    }
    attr.needsUpdate = true
    ;(this.smoke.material as THREE.PointsMaterial).opacity = Math.min(span(t, 1500, 2600), 1 - span(t, 7600, 9000))
  }
}

registerScene('fireplace', () => new FireplaceScene())