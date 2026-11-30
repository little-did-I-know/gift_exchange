import * as CANNON from 'cannon-es'
import * as THREE from 'three'
import type { Theme } from '../themes/themes'
import { backdropTexture, noiseTexture, shade } from './materials'
import { registerScene } from './scene'
import { revealFilms } from './revealFilms'
import { paintTexture } from './sprites'
import { drawNameTexture } from './textTexture'
import { ThreeScene, clamp01, easeInOut, easeOut, span } from './threeBase'

const BALL_COUNT = 14
const BALL_RADIUS = 0.28
const GLOBE_RADIUS = 2
const GLOBE_CENTER = new THREE.Vector3(0, 1.3, 0)
const PARTY_COLORS = ['#ffd23f', '#ff5a5f', '#4dd0e1', '#9ccc65', '#ff9800', '#ba68c8']

/** Colors for the balls: a party mix, or evenly spaced grays for the Minimal theme. */
export function ballColors(theme: Theme, count: number): string[] {
  if (theme.id === 'minimal') {
    return Array.from({ length: count }, (_, i) => {
      const level = Math.round(70 + (150 * i) / Math.max(1, count - 1))
      const hex = level.toString(16).padStart(2, '0')
      return `#${hex}${hex}${hex}`
    })
  }
  return Array.from({ length: count }, (_, i) => PARTY_COLORS[i % PARTY_COLORS.length])
}

const EXIT = new THREE.Vector3(1.45, 0.2, 1.0)
const TRAY = new THREE.Vector3(2.7, -1.0, 1.9)
const FRONT = new THREE.Vector3(0, 1.0, 4.2)

/** A lottery ball: lacquered colour with two white discs carrying its number, like the real thing. */
function ballTexture(color: string, number: number): THREE.CanvasTexture {
  return paintTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, w, h)
    for (const x of [w * 0.25, w * 0.75]) {
      ctx.fillStyle = '#fbfbf6'
      ctx.beginPath()
      ctx.arc(x, h / 2, 30, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1b1b1b'
      ctx.font = 'bold 36px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(number), x, h / 2 + 2)
    }
  })
}

/** Balls tumble in a glass globe; the chosen one rolls out, comes forward, and splits open to show the name. */
export class BallMachineScene extends ThreeScene {
  private readonly world = new CANNON.World({ gravity: new CANNON.Vec3(0, -14, 0) })
  private readonly balls: { body: CANNON.Body; mesh: THREE.Mesh }[] = []
  private escaped = false
  private start = new THREE.Vector3()
  private reveal3d: THREE.Group | null = null
  private top!: THREE.Mesh
  private bottom!: THREE.Mesh
  private card!: THREE.Mesh

  protected build(): void {
    const { colors } = this.theme
    const light = new THREE.Color(colors.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6
    this.camera.position.set(0, 2.0, 10.2)
    this.camera.lookAt(0, 0.9, 0)
    this.scene.environmentIntensity = light ? 0.45 : 0.4
    this.renderer.toneMappingExposure = light ? 0.95 : 1.0
    this.setFinish(light ? 0.2 : 0.5, 0.035)
    if (this.bloom) {
      this.bloom.threshold = 1.0
      this.bloom.strength = light ? 0.1 : 0.32
    }

    const backdrop = new THREE.Mesh(
      new THREE.SphereGeometry(60, 32, 16),
      new THREE.MeshBasicMaterial({ map: backdropTexture(shade(colors.bg, light ? 0.55 : 1), shade(colors.bgDeep, light ? 0.55 : 1), colors.accent), side: THREE.BackSide, toneMapped: false }),
    )
    backdrop.position.y = 10
    this.scene.add(backdrop)

    this.scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(colors.bgDeep), light ? 0.25 : 0.22))
    const key = new THREE.SpotLight(new THREE.Color('#fff3e0'), light ? 300 : 520, 50, 0.55, 0.8, 2)
    key.position.set(-5, 10, 7)
    key.target.position.set(0, 0.6, 0)
    this.scene.add(key, key.target)
    this.configureShadow(key)
    const rim = new THREE.DirectionalLight(new THREE.Color(colors.accent2), light ? 0.4 : 1.3)
    rim.position.set(6, 3, -6)
    this.scene.add(rim)

    const stage = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.7, 0.3, 64),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colors.bg).multiplyScalar(light ? 0.5 : 0.35),
        roughness: 0.28,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        bumpMap: noiseTexture(256, 3, 9, [6, 6]),
        bumpScale: 0.1,
      }),
    )
    stage.position.y = -1.9
    stage.receiveShadow = true
    this.scene.add(stage)

    this.scene.add(this.makePedestal())

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(GLOBE_RADIUS, 64, 40),
      this.quality === 'high'
        ? new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            transmission: 1,
            thickness: 0.15,
            ior: 1.35,
            roughness: 0.02,
            envMapIntensity: 1.6,
          })
        : new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.16,
            roughness: 0.05,
            envMapIntensity: 2,
            depthWrite: false,
          }),
    )
    globe.position.copy(GLOBE_CENTER)
    globe.renderOrder = 2
    this.scene.add(globe)

    const chrome = new THREE.MeshStandardMaterial({ color: 0xe4e6ea, metalness: 1, roughness: 0.18, side: THREE.DoubleSide })
    const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 2.6, 32, 1, true, Math.PI / 2, Math.PI), chrome)
    chute.position.set(2.1, -0.4, 1.4)
    chute.rotation.set(0, 0, -0.62 + Math.PI / 2)
    chute.castShadow = true
    this.scene.add(chute)

    const palette = ballColors(this.theme, BALL_COUNT)
    const sphere = new THREE.SphereGeometry(BALL_RADIUS, 32, 24)
    for (let i = 0; i < BALL_COUNT; i++) {
      const body = new CANNON.Body({ mass: 0.2, shape: new CANNON.Sphere(BALL_RADIUS) })
      this.placeBall(body)
      body.linearDamping = 0.05
      this.world.addBody(body)
      const mesh = new THREE.Mesh(
        sphere,
        new THREE.MeshPhysicalMaterial({ map: ballTexture(palette[i], i + 1), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }),
      )
      mesh.castShadow = true
      this.scene.add(mesh)
      this.balls.push({ body, mesh })
    }
    this.buildOpening()
  }

  /** A turned brass pedestal with a collar where the globe sits. */
  private makePedestal(): THREE.Group {
    const group = new THREE.Group()
    const brass = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.theme.colors.accent), metalness: 1, roughness: 0.22 })
    const profile = [
      [1.9, 0], [1.9, 0.12], [1.55, 0.2], [1.2, 0.35], [0.95, 0.8], [0.9, 1.1], [1.15, 1.25], [1.3, 1.45], [1.05, 1.6], [0.0, 1.6],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const stand = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), brass)
    stand.position.y = -1.75
    stand.castShadow = true
    stand.receiveShadow = true
    group.add(stand)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.1, 24, 64), brass)
    collar.rotation.x = Math.PI / 2
    collar.position.y = -0.15
    collar.castShadow = true
    group.add(collar)
    return group
  }

  private placeBall(body: CANNON.Body): void {
    body.position.set(
      GLOBE_CENTER.x + (Math.random() - 0.5) * 2,
      GLOBE_CENTER.y + (Math.random() - 0.5) * 2,
      GLOBE_CENTER.z + (Math.random() - 0.5) * 2,
    )
    body.velocity.set(0, 0, 0)
  }

  /** The chosen ball splits into two halves with the name card inside. */
  private buildOpening(): void {
    const shell = new THREE.MeshPhysicalMaterial({ color: 0xffd23f, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide })
    this.top = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), shell)
    this.bottom = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shell)
    this.card = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.39),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, color: 0xd6d6d6 }),
    )
    this.card.position.z = 0.02
    this.reveal3d = new THREE.Group()
    this.reveal3d.add(this.top, this.bottom, this.card)
    this.reveal3d.visible = false
    this.scene.add(this.reveal3d)
  }

  protected onRevealStart(_giver: string, receiver: string): void {
    const material = this.card.material as THREE.MeshBasicMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(drawNameTexture(receiver, this.theme))
    material.map.colorSpace = THREE.SRGBColorSpace
    material.map.anisotropy = 8
    material.needsUpdate = true
    ;(this.top.material as THREE.MeshPhysicalMaterial).color.set(ballColors(this.theme, BALL_COUNT)[0])
    this.escaped = false
  }

  protected onRevealEnd(): void {
    if (this.reveal3d) this.reveal3d.visible = false
    const chosen = this.balls[0]
    if (this.escaped) {
      this.placeBall(chosen.body)
      this.world.addBody(chosen.body)
    }
    chosen.mesh.visible = true
    chosen.mesh.scale.setScalar(1)
    this.escaped = false
  }

  protected tick(dt: number, revealT: number): void {
    this.agitate(dt)
    this.world.step(1 / 60, dt, 3)
    this.contain()
    for (const { body, mesh } of this.balls) {
      if (mesh === this.balls[0].mesh && this.escaped) continue
      mesh.position.set(body.position.x, body.position.y, body.position.z)
      mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w)
    }
    if (revealT >= 0) this.animateChosen(revealT)
  }

  /** Air jets from below keep the balls churning. */
  private agitate(dt: number): void {
    for (const { body } of this.balls) {
      if (body.position.y < GLOBE_CENTER.y - 0.1) body.velocity.y += (20 + Math.random() * 40) * dt * 2
      body.velocity.x += (Math.random() - 0.5) * 50 * dt
      body.velocity.z += (Math.random() - 0.5) * 50 * dt
    }
  }

  /** Keeps balls inside the glass sphere and bounces them off its wall. */
  private contain(): void {
    const limit = GLOBE_RADIUS - BALL_RADIUS
    const normal = new CANNON.Vec3()
    for (const { body } of this.balls) {
      normal.set(body.position.x - GLOBE_CENTER.x, body.position.y - GLOBE_CENTER.y, body.position.z - GLOBE_CENTER.z)
      const dist = normal.length()
      if (dist <= limit) continue
      normal.scale(1 / dist, normal)
      body.position.set(GLOBE_CENTER.x + normal.x * limit, GLOBE_CENTER.y + normal.y * limit, GLOBE_CENTER.z + normal.z * limit)
      const into = body.velocity.dot(normal)
      if (into > 0) body.velocity.vsub(normal.scale(into * 1.85), body.velocity)
    }
  }

  /** Timeline (ms): 1500 leaves the globe, 3000 rolls down the chute, 4500 comes forward, 6000 splits open, 8500 fades. */
  private animateChosen(t: number): void {
    const chosen = this.balls[0]
    if (t >= 1500 && !this.escaped) {
      this.escaped = true
      this.start.copy(chosen.mesh.position)
      this.world.removeBody(chosen.body)
    }
    if (!this.escaped || !this.reveal3d) return

    const mesh = chosen.mesh
    const toExit = easeInOut(span(t, 1500, 3000))
    const roll = easeInOut(span(t, 3000, 4500))
    const forward = easeInOut(span(t, 4500, 6000))
    const open = easeOut(span(t, 6000, 7500))
    const fade = clamp01(1 - span(t, 8500, 9000))

    const position = new THREE.Vector3().lerpVectors(this.start, EXIT, toExit)
    position.lerp(TRAY, roll)
    position.lerp(FRONT, forward)
    position.y += Math.sin(forward * Math.PI) * 0.8
    const scale = 1 + forward * 3.2

    if (t < 6000) {
      mesh.visible = true
      mesh.position.copy(position)
      mesh.scale.setScalar(scale)
      mesh.rotation.z -= 0.2 * (roll > 0 && roll < 1 ? 1 : 0.3)
      this.reveal3d.visible = false
    } else {
      mesh.visible = false
      this.reveal3d.visible = true
      this.reveal3d.position.copy(FRONT)
      this.reveal3d.scale.setScalar(scale)
      this.top.rotation.x = -open * 1.3
      this.top.position.set(0, open * 0.06, -open * 0.04)
      this.bottom.rotation.x = open * 1.3
      this.bottom.position.set(0, -open * 0.06, -open * 0.04)
      this.card.scale.setScalar(0.2 + open * 0.8)
      ;(this.card.material as THREE.MeshBasicMaterial).opacity = fade
      for (const half of [this.top, this.bottom]) {
        const material = half.material as THREE.MeshPhysicalMaterial
        material.transparent = true
        material.opacity = fade
      }
    }
  }
}

registerScene('ball-machine', () => new BallMachineScene(revealFilms['ball-machine']))
