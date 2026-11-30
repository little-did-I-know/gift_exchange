import * as THREE from 'three'
import { brickMap, woodTexture, noiseTexture } from './materials'
import { registerScene } from './scene'
import { revealFilms } from './revealFilms'
import { softDotTexture } from './sprites'
import { fitText } from './textTexture'
import { ThreeScene, clamp01, easeInOut, span } from './threeBase'

const FIRE_COUNT = 420
const EMBER_COUNT = 46
const SMOKE_COUNT = 2400
const NAME_W = 512
const NAME_H = 192
/** World size of the floating name. */
const NAME_WORLD_W = 4.6
const NAME_CENTER = new THREE.Vector3(0, 3.7, 1.4)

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

/** A crackling hearth. Names rise out of the smoke and gather into letters. */
export class FireplaceScene extends ThreeScene {
  private fire!: THREE.Points
  private fireVel = new Float32Array(FIRE_COUNT * 3)
  private fireLife = new Float32Array(FIRE_COUNT)
  private embers!: THREE.Points
  private emberVel = new Float32Array(EMBER_COUNT * 3)
  private emberLife = new Float32Array(EMBER_COUNT)
  private smoke!: THREE.Points
  private smokeStart = new Float32Array(SMOKE_COUNT * 3)
  private smokeTarget = new Float32Array(SMOKE_COUNT * 3)
  private smokeDelay = new Float32Array(SMOKE_COUNT)
  private smokeSeed = new Float32Array(SMOKE_COUNT)
  private light!: THREE.PointLight
  private coals!: THREE.Mesh
  private clock = 0

  protected build(): void {
    this.camera.position.set(0, 2.4, 7.5)
    this.camera.lookAt(0, 2.3, 0)
    this.scene.environmentIntensity = 0.08
    this.renderer.toneMappingExposure = 1.15
    this.setFinish(0.55, 0.04)
    if (this.bloom) {
      this.bloom.threshold = 0.7
      this.bloom.strength = 0.6
      this.bloom.radius = 0.8
    }
    this.scene.add(new THREE.HemisphereLight(0x6b4a3a, 0x120a07, 0.35))

    const brick = brickMap(4, [2.6, 2.1])
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(11, 7.5, 0.4),
      new THREE.MeshStandardMaterial({ map: brick, bumpMap: brick, bumpScale: 3, roughness: 0.95 }),
    )
    wall.position.set(0, 3.2, -1.7)
    wall.receiveShadow = true
    this.scene.add(wall)

    // The firebox: a deep dark recess, sooty at the back.
    const opening = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.7, 0.2), new THREE.MeshBasicMaterial({ color: 0x060302 }))
    opening.position.set(0, 1.35, -1.45)
    this.scene.add(opening)
    const surround = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.9, bumpMap: noiseTexture(256, 3, 17, [3, 1]), bumpScale: 1.5 })
    for (const x of [-2.15, 2.15]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.85, 0.5), surround)
      post.position.set(x, 1.42, -1.35)
      this.scene.add(post)
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.4, 0.5), surround)
    lintel.position.set(0, 2.9, -1.35)
    this.scene.add(lintel)

    const walnut = new THREE.MeshStandardMaterial({ map: woodTexture('#3a2314', 3, [2, 1]), roughness: 0.5, metalness: 0 })
    const mantel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 0.95), walnut)
    mantel.position.set(0, 3.2, -1.05)
    this.scene.add(mantel)
    const moulding = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.75), walnut)
    moulding.position.set(0, 3.0, -1.2)
    this.scene.add(moulding)

    const hearth = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 0.18, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x4a3a33, roughness: 0.75, bumpMap: noiseTexture(256, 2, 23, [3, 1]), bumpScale: 1.2 }),
    )
    hearth.position.set(0, 0.09, -0.65)
    this.scene.add(hearth)

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 10),
      new THREE.MeshStandardMaterial({ map: woodTexture('#24160e', 9, [6, 4]), roughness: 0.4 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, -0.001, 1)
    this.scene.add(floor)

    this.buildLogs()

    this.light = new THREE.PointLight(0xff8a3d, 30, 22, 2)
    this.light.position.set(0, 0.9, -0.6)
    this.scene.add(this.light)

    this.buildFire()
    this.buildSmoke()
    this.addSnow(60)
  }

  private buildLogs(): void {
    const bark = new THREE.MeshStandardMaterial({ map: woodTexture('#2a170c', 5, [1, 2]), roughness: 1, bumpMap: noiseTexture(256, 2, 31, [2, 2]), bumpScale: 2 })
    const logs: [number, number, number, number][] = [
      [-0.3, 0.3, 0.36, -1.15],
      [0.25, -0.25, 0.3, -1.1],
      [0.0, 0.05, 0.62, -1.28],
    ]
    for (const [x, angle, y, z] of logs) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 2.1, 20), bark)
      log.rotation.z = Math.PI / 2
      log.rotation.y = angle
      log.position.set(x, y, z)
      this.scene.add(log)
    }
    // A bed of glowing coals under the logs.
    this.coals = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 32),
      new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff5a14, emissiveIntensity: 1.6, roughness: 1, bumpMap: noiseTexture(128, 1, 41, [4, 4]), bumpScale: 3 }),
    )
    this.coals.rotation.x = -Math.PI / 2
    this.coals.scale.set(1.15, 0.6, 1)
    this.coals.position.set(0, 0.2, -1.1)
    this.scene.add(this.coals)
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
        size: 0.85,
        map: softDotTexture(),
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.fire.frustumCulled = false
    this.scene.add(this.fire)

    const emberPositions = new Float32Array(EMBER_COUNT * 3)
    for (let i = 0; i < EMBER_COUNT; i++) this.respawnEmber(i, emberPositions, true)
    const emberGeometry = new THREE.BufferGeometry()
    emberGeometry.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3))
    this.embers = new THREE.Points(
      emberGeometry,
      new THREE.PointsMaterial({
        size: 0.07,
        color: new THREE.Color(1, 0.55, 0.15).multiplyScalar(2.2),
        map: softDotTexture(),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.embers.frustumCulled = false
    this.scene.add(this.embers)
  }

  private respawnFire(i: number, positions: Float32Array, scatter = false): void {
    positions[i * 3] = (Math.random() - 0.5) * 1.4
    positions[i * 3 + 1] = 0.3 + (scatter ? Math.random() * 1.3 : 0)
    positions[i * 3 + 2] = -1.15 + (Math.random() - 0.5) * 0.4
    this.fireVel[i * 3] = (Math.random() - 0.5) * 0.25
    this.fireVel[i * 3 + 1] = 0.9 + Math.random() * 1.2
    this.fireVel[i * 3 + 2] = 0
    this.fireLife[i] = scatter ? Math.random() : 1
  }

  private respawnEmber(i: number, positions: Float32Array, scatter = false): void {
    positions[i * 3] = (Math.random() - 0.5) * 1.3
    positions[i * 3 + 1] = 0.4 + (scatter ? Math.random() * 2.2 : 0)
    positions[i * 3 + 2] = -1.15 + (Math.random() - 0.5) * 0.5
    this.emberVel[i * 3] = (Math.random() - 0.5) * 0.5
    this.emberVel[i * 3 + 1] = 0.8 + Math.random() * 1.2
    this.emberVel[i * 3 + 2] = (Math.random() - 0.3) * 0.3
    this.emberLife[i] = scatter ? Math.random() : 1
  }

  private buildSmoke(): void {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOKE_COUNT * 3), 3))
    this.smoke = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.115,
        color: 0xfff1e0,
        map: softDotTexture(),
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
    this.clock += dt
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
      // Black-body ramp: white-yellow at the base, orange in the middle, deep red and gone at the tip.
      col.setXYZ(i, life * 0.9, life * life * 0.5, life * life * life * 0.14)
    }
    pos.needsUpdate = true
    col.needsUpdate = true

    const emberPos = this.embers.geometry.getAttribute('position') as THREE.BufferAttribute
    const e = emberPos.array as Float32Array
    for (let i = 0; i < EMBER_COUNT; i++) {
      this.emberLife[i] -= dt * 0.35
      if (this.emberLife[i] <= 0) this.respawnEmber(i, e)
      e[i * 3] += (this.emberVel[i * 3] + Math.sin(this.clock * 3 + i) * 0.3) * dt
      e[i * 3 + 1] += this.emberVel[i * 3 + 1] * dt
      e[i * 3 + 2] += this.emberVel[i * 3 + 2] * dt
    }
    emberPos.needsUpdate = true

    // A slow breathing glow plus quick flicker, like a real fire throwing light on the room.
    const flicker = 1 + Math.sin(this.clock * 7) * 0.08 + Math.sin(this.clock * 13.3) * 0.06 + (Math.random() - 0.5) * 0.12
    this.light.intensity = 30 * flicker
    ;(this.coals.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4 + Math.sin(this.clock * 2.2) * 0.35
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

registerScene('fireplace', () => new FireplaceScene(revealFilms.fireplace))
