import * as THREE from 'three'
import { registerScene } from './scene'
import { drawNameTexture } from './textTexture'
import { ThreeScene, clamp01, easeInOut, easeOut, span } from './threeBase'

const SHAKE_FROM = 1000
const SHAKE_TO = 2400
const SHAKE_MAX = 0.12
const CONFETTI_COUNT = 160
const CONFETTI_COLORS = [0xd6336c, 0x339af0, 0xffd43b, 0x69db7c, 0xffffff]

/** Radians the box is tilted at `tMs` into the reveal: a quick wobble that fades in and out. */
export function shakeAngle(tMs: number): number {
  if (tMs <= SHAKE_FROM || tMs >= SHAKE_TO) return 0
  const progress = (tMs - SHAKE_FROM) / (SHAKE_TO - SHAKE_FROM)
  return Math.sin(tMs * 0.05) * SHAKE_MAX * Math.sin(Math.PI * progress)
}

/** A wrapped present that shakes, loses its lid in a burst of confetti, and lifts out a name card. */
export class GiftBoxScene extends ThreeScene {
  private readonly box = new THREE.Group()
  private readonly lid = new THREE.Group()
  private readonly ribbon = new THREE.Group()
  private card!: THREE.Mesh
  private glow!: THREE.PointLight
  private confetti!: THREE.Points
  private confettiVel = new Float32Array(CONFETTI_COUNT * 3)
  private burst = false
  private clock = 0

  protected build(): void {
    const { colors } = this.theme
    this.camera.position.set(0, 2.2, 9)
    this.camera.lookAt(0, 1.5, 0)
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.1))
    const key = new THREE.DirectionalLight(0xffffff, 1.6)
    key.position.set(3, 6, 6)
    this.scene.add(key)
    this.glow = new THREE.PointLight(new THREE.Color(colors.accent), 0, 20)
    this.glow.position.set(0, 1.4, 1.5)
    this.scene.add(this.glow)

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7, 48),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.bgDeep), roughness: 0.9 }),
    )
    floor.rotation.x = -Math.PI / 2
    this.scene.add(floor)

    const wrap = new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.accent), roughness: 0.4 })
    const tie = new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.accent2), roughness: 0.35 })

    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 2), wrap)
    body.position.y = 0.7
    this.box.add(body)

    const lidBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 2.2), wrap)
    this.lid.add(lidBox)
    this.lid.position.y = 1.62
    this.box.add(this.lid)

    const bandA = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.42, 2.04), tie)
    const bandB = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.42, 0.32), tie)
    bandA.position.y = bandB.position.y = 0.7
    this.ribbon.add(bandA, bandB)
    this.box.add(this.ribbon)
    const lidBandA = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.47, 2.24), tie)
    const lidBandB = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.47, 0.32), tie)
    this.lid.add(lidBandA, lidBandB)
    for (const rotation of [0.6, -0.6]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.11, 12, 28), tie)
      loop.position.y = 0.4
      loop.rotation.set(0, 0, rotation)
      loop.scale.set(1, 1.3, 1)
      this.lid.add(loop)
    }
    this.scene.add(this.box)

    this.card = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshBasicMaterial({ transparent: true }))
    this.card.visible = false
    this.scene.add(this.card)

    this.buildConfetti()
  }

  private buildConfetti(): void {
    const positions = new Float32Array(CONFETTI_COUNT * 3)
    const colors = new Float32Array(CONFETTI_COUNT * 3)
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      new THREE.Color(CONFETTI_COLORS[i % CONFETTI_COLORS.length]).toArray(colors, i * 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.confetti = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.14, vertexColors: true }))
    this.confetti.visible = false
    this.confetti.frustumCulled = false
    this.scene.add(this.confetti)
  }

  protected onRevealStart(_giver: string, receiver: string): void {
    const material = this.card.material as THREE.MeshBasicMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(drawNameTexture(receiver, this.theme))
    material.map.colorSpace = THREE.SRGBColorSpace
    material.opacity = 1
    material.needsUpdate = true
    this.burst = false
  }

  protected onRevealEnd(): void {
    this.card.visible = false
    this.confetti.visible = false
    this.burst = false
    this.lid.position.set(0, 1.62, 0)
    this.lid.rotation.set(0, 0, 0)
    this.ribbon.scale.set(1, 1, 1)
    this.box.rotation.z = 0
    this.glow.intensity = 0
  }

  protected tick(dt: number, revealT: number): void {
    this.clock += dt
    this.box.position.y = revealT < 0 ? Math.sin(this.clock * 1.6) * 0.06 : 0
    this.updateConfetti(dt)
    if (revealT >= 0) this.animate(revealT)
  }

  /** Timeline (ms): 1000 shake, 2400 ribbon unties, 3600 lid pops with confetti, 5200 card rises, 8500 fades. */
  private animate(t: number): void {
    this.box.rotation.z = shakeAngle(t)

    const untie = easeInOut(span(t, 2400, 3400))
    this.ribbon.scale.setScalar(1 - untie * 0.02)
    this.ribbon.visible = untie < 0.98

    const pop = span(t, 3600, 5200)
    const arc = easeOut(pop)
    this.lid.position.set(arc * -2.4, 1.62 + Math.sin(pop * Math.PI) * 1.8 - pop * 0.4, arc * 0.8)
    this.lid.rotation.set(arc * 0.5, 0, arc * -1.2)

    if (t >= 3600 && !this.burst) this.startBurst()

    const rise = easeInOut(span(t, 5200, 7000))
    this.card.visible = t >= 5200
    this.card.position.set(0, 0.6 + rise * 2.6, rise * 1.8)
    this.card.scale.setScalar(0.4 + rise * 1.5)
    this.glow.intensity = rise * 60 * (0.8 + 0.2 * Math.sin(t / 120))
    const fade = clamp01(1 - span(t, 8500, 9000))
    ;(this.card.material as THREE.MeshBasicMaterial).opacity = fade
  }

  private startBurst(): void {
    this.burst = true
    const attr = this.confetti.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      attr.setXYZ(i, (Math.random() - 0.5) * 1.4, 1.8, (Math.random() - 0.5) * 1.4)
      this.confettiVel[i * 3] = (Math.random() - 0.5) * 6
      this.confettiVel[i * 3 + 1] = 4 + Math.random() * 6
      this.confettiVel[i * 3 + 2] = (Math.random() - 0.3) * 5
    }
    attr.needsUpdate = true
    this.confetti.visible = true
  }

  private updateConfetti(dt: number): void {
    if (!this.confetti.visible) return
    const attr = this.confetti.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      this.confettiVel[i * 3 + 1] -= 9 * dt
      attr.setXYZ(
        i,
        attr.getX(i) + this.confettiVel[i * 3] * dt,
        Math.max(0.05, attr.getY(i) + this.confettiVel[i * 3 + 1] * dt),
        attr.getZ(i) + this.confettiVel[i * 3 + 2] * dt,
      )
    }
    attr.needsUpdate = true
  }
}

registerScene('gift-box', () => new GiftBoxScene())