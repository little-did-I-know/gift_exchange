import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { revealFilms } from './revealFilms'
import { backdropTexture, noiseTexture } from './materials'
import { registerScene } from './scene'
import { paintTexture, seeded } from './sprites'
import { drawNameTexture } from './textTexture'
import { ThreeScene, clamp01, easeInOut, easeOut, span } from './threeBase'

const SHAKE_FROM = 1000
const SHAKE_TO = 2400
const SHAKE_MAX = 0.12
const CONFETTI_COUNT = 64
const CONFETTI_COLORS = [0xbc315e, 0x188e8e, 0x2857ad, 0xe09424]
const LID_REST_Y = 1.62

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
  private hollow!: THREE.Mesh
  private glow!: THREE.PointLight
  private confetti!: THREE.InstancedMesh
  private readonly confettiPos = new Float32Array(CONFETTI_COUNT * 3)
  private readonly confettiVel = new Float32Array(CONFETTI_COUNT * 3)
  private readonly confettiRot = new Float32Array(CONFETTI_COUNT * 3)
  private readonly confettiSpin = new Float32Array(CONFETTI_COUNT * 3)
  private readonly dummy = new THREE.Object3D()
  private burst = false
  private clock = 0

  protected build(): void {
    const { colors } = this.theme
    this.camera.position.set(0, 2.6, 9.4)
    this.camera.lookAt(0, 1.6, 0)
    this.scene.environmentIntensity = 0.3
    this.renderer.toneMappingExposure = 0.8
    this.setFinish(0.18, 0.03)
    if (this.bloom) {
      this.bloom.threshold = 1.0
      this.bloom.strength = 0.18
    }

    const backdrop = new THREE.Mesh(
      new THREE.SphereGeometry(60, 32, 16),
      new THREE.MeshBasicMaterial({ map: backdropTexture(colors.bgDeep, new THREE.Color(colors.accent).lerp(new THREE.Color(0xffffff), 0.5).getStyle(), '#ffffff'), side: THREE.BackSide, toneMapped: false }),
    )
    backdrop.position.y = 10
    this.scene.add(backdrop)

    this.scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(colors.bgDeep), 0.25))
    const key = new THREE.DirectionalLight(0xfff4e6, 1.5)
    key.position.set(-4, 8, 6)
    this.scene.add(key)
    this.configureShadow(key, 6)
    const rim = new THREE.DirectionalLight(new THREE.Color(colors.accent2), 0.5)
    rim.position.set(5, 4, -5)
    this.scene.add(rim)
    this.glow = new THREE.PointLight(new THREE.Color(colors.accent), 0, 20, 2)
    this.glow.position.set(0, 1.4, 1.5)
    this.scene.add(this.glow)

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(16, 64),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colors.bgDeep).lerp(new THREE.Color(colors.accent), 0.22),
        roughness: 0.55,
        clearcoat: 0.35,
        clearcoatRoughness: 0.5,
        bumpMap: noiseTexture(256, 4, 5, [8, 8]),
        bumpScale: 0.15,
      }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.scene.add(floor)

    const wrap = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.wrappingPaper(colors.accent, colors.paper),
      roughness: 0.38,
      clearcoat: 0.5,
      clearcoatRoughness: 0.35,
    })
    const satin = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colors.accent2),
      roughness: 0.3,
      sheen: 1,
      sheenColor: new THREE.Color(colors.accent2).lerp(new THREE.Color(0xffffff), 0.5),
      sheenRoughness: 0.35,
    })

    const body = new THREE.Mesh(new RoundedBoxGeometry(2, 1.4, 2, 4, 0.05), wrap)
    body.position.y = 0.7
    this.box.add(body)
    this.hollow = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), new THREE.MeshStandardMaterial({ color: 0x2b0d1c, roughness: 1 }))
    this.hollow.rotation.x = -Math.PI / 2
    this.hollow.position.y = 1.405
    this.hollow.visible = false
    this.box.add(this.hollow)
    const lidBox = new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.45, 2.2, 4, 0.06), wrap)
    this.lid.add(lidBox)
    this.lid.position.y = LID_REST_Y
    this.box.add(this.lid)

    const bandA = new THREE.Mesh(new RoundedBoxGeometry(0.34, 1.43, 2.05, 3, 0.02), satin)
    const bandB = new THREE.Mesh(new RoundedBoxGeometry(2.05, 1.43, 0.34, 3, 0.02), satin)
    bandA.position.y = bandB.position.y = 0.7
    this.ribbon.add(bandA, bandB)
    this.box.add(this.ribbon)
    const lidBandA = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.48, 2.25, 3, 0.02), satin)
    const lidBandB = new THREE.Mesh(new RoundedBoxGeometry(2.25, 0.48, 0.34, 3, 0.02), satin)
    this.lid.add(lidBandA, lidBandB)
    this.lid.add(this.makeBow(satin))
    this.box.traverse((o) => {
      o.castShadow = true
      o.receiveShadow = true
    })
    this.scene.add(this.box)

    this.card = new THREE.Mesh(
      new RoundedBoxGeometry(1.6, 1, 0.03, 3, 0.012),
      new THREE.MeshStandardMaterial({ roughness: 0.85, color: 0xd0d0d0, transparent: true }),
    )
    this.card.visible = false
    this.card.castShadow = true
    this.scene.add(this.card)

    this.buildConfetti()
  }

  /** Wrapping paper: a soft tone-on-tone pattern of dots and small flecks. */
  private wrappingPaper(base: string, light: string): THREE.CanvasTexture {
    return paintTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = base
        ctx.fillRect(0, 0, w, h)
        const random = seeded(21)
        ctx.fillStyle = 'rgba(255,255,255,0.22)'
        for (let y = 0; y < 4; y++)
          for (let x = 0; x < 4; x++) {
            ctx.beginPath()
            ctx.arc(x * 64 + (y % 2) * 32 + 16, y * 64 + 32, 9, 0, Math.PI * 2)
            ctx.fill()
          }
        ctx.fillStyle = light
        ctx.globalAlpha = 0.5
        for (let i = 0; i < 18; i++) ctx.fillRect(random() * w, random() * h, 3, 3)
        ctx.globalAlpha = 1
      },
      { repeat: [1.4, 1.4] },
    )
  }

  /** A satin bow: two flattened loops, a knot and two tails. */
  private makeBow(material: THREE.Material): THREE.Group {
    const bow = new THREE.Group()
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 16, 40), material)
      loop.scale.set(1, 1.25, 0.55)
      loop.position.set(side * 0.38, 0.5, 0)
      loop.rotation.set(0.15, side * 0.25, side * -0.55)
      bow.add(loop)
      const tail = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.75, 0.03, 2, 0.01), material)
      tail.position.set(side * 0.3, 0.3, 0.45)
      tail.rotation.set(-0.5, 0, side * 0.5)
      bow.add(tail)
    }
    const knot = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 4, 0.1), material)
    knot.position.y = 0.45
    bow.add(knot)
    return bow
  }

  private buildConfetti(): void {
    this.confetti = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.2, 0.11),
      new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.25, side: THREE.DoubleSide }),
      CONFETTI_COUNT,
    )
    for (let i = 0; i < CONFETTI_COUNT; i++) this.confetti.setColorAt(i, new THREE.Color(CONFETTI_COLORS[i % CONFETTI_COLORS.length]))
    this.confetti.visible = false
    this.confetti.frustumCulled = false
    this.confetti.castShadow = true
    this.scene.add(this.confetti)
  }

  protected onRevealStart(_giver: string, receiver: string): void {
    const material = this.card.material as THREE.MeshStandardMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(drawNameTexture(receiver, this.theme, { border: false }))
    material.map.colorSpace = THREE.SRGBColorSpace
    material.map.anisotropy = 8
    material.opacity = 1
    material.needsUpdate = true
    this.burst = false
  }

  protected onRevealEnd(): void {
    this.card.visible = false
    this.hollow.visible = false
    this.confetti.visible = false
    this.burst = false
    this.lid.position.set(0, LID_REST_Y, 0)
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
    this.lid.position.set(arc * -2.4, LID_REST_Y + Math.sin(pop * Math.PI) * 1.8 - pop * 0.4, arc * 0.8)
    this.lid.rotation.set(arc * 0.5, 0, arc * -1.2)

    this.hollow.visible = t >= 3700
    if (t >= 3600 && !this.burst) this.startBurst()

    const rise = easeInOut(span(t, 5200, 7000))
    this.card.visible = t >= 5200
    this.card.position.set(0, 0.6 + rise * 2.6, rise * 1.8)
    this.card.scale.setScalar(0.4 + rise * 1.5)
    this.glow.intensity = rise * 40 * (0.8 + 0.2 * Math.sin(t / 120))
    const fade = clamp01(1 - span(t, 8500, 9000))
    ;(this.card.material as THREE.MeshStandardMaterial).opacity = fade
  }

  private startBurst(): void {
    this.burst = true
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const side = Math.random() < 0.5 ? -1 : 1
      this.confettiPos.set([side * (0.1 + Math.random() * 0.6), 1.8, (Math.random() - 0.5) * 1.4], i * 3)
      this.confettiVel.set([side * (1.4 + Math.random() * 2.6), 3.6 + Math.random() * 2.8, (Math.random() - 0.35) * 3], i * 3)
      this.confettiRot.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3)
      this.confettiSpin.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14], i * 3)
    }
    this.confetti.visible = true
  }

  private updateConfetti(dt: number): void {
    if (!this.confetti.visible) return
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const o = i * 3
      // Paper falls slowly: strong air drag, so it flutters down instead of dropping like a stone.
      this.confettiVel[o] *= 1 - 1.2 * dt
      this.confettiVel[o + 1] = this.confettiVel[o + 1] * (1 - 1.6 * dt) - 3.2 * dt
      this.confettiVel[o + 2] *= 1 - 1.2 * dt
      const grounded = this.confettiPos[o + 1] <= 0.05
      if (!grounded) {
        for (let axis = 0; axis < 3; axis++) {
          this.confettiPos[o + axis] += this.confettiVel[o + axis] * dt
          this.confettiRot[o + axis] += this.confettiSpin[o + axis] * dt
        }
      }
      this.confettiPos[o + 1] = Math.max(0.05, this.confettiPos[o + 1])
      this.dummy.position.set(this.confettiPos[o], this.confettiPos[o + 1], this.confettiPos[o + 2])
      this.dummy.rotation.set(grounded ? -Math.PI / 2 : this.confettiRot[o], this.confettiRot[o + 1], this.confettiRot[o + 2])
      this.dummy.updateMatrix()
      this.confetti.setMatrixAt(i, this.dummy.matrix)
    }
    this.confetti.instanceMatrix.needsUpdate = true
  }
}

registerScene('gift-box', () => new GiftBoxScene(revealFilms['gift-box']))
