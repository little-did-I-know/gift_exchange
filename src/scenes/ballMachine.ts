import * as CANNON from 'cannon-es'
import * as THREE from 'three'
import type { Theme } from '../themes/themes'
import { registerScene } from './scene'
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
    this.camera.position.set(0, 1.6, 10)
    this.camera.lookAt(0, 0.9, 0)
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.8))
    const key = new THREE.PointLight(new THREE.Color(colors.accent), 120, 50)
    key.position.set(-4, 7, 6)
    this.scene.add(key)
    const fill = new THREE.PointLight(new THREE.Color(colors.accent2), 60, 50)
    fill.position.set(5, 2, 6)
    this.scene.add(fill)

    const stage = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.8, 0.3, 48),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.bg), roughness: 0.5, metalness: 0.2 }),
    )
    stage.position.y = -1.9
    this.scene.add(stage)

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.5, 1.1, 32),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.accent), metalness: 0.6, roughness: 0.3 }),
    )
    base.position.set(0, -1.1, 0)
    this.scene.add(base)

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(GLOBE_RADIUS, 40, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        roughness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    globe.position.copy(GLOBE_CENTER)
    globe.renderOrder = 2
    this.scene.add(globe)

    const chute = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.14, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.5, roughness: 0.3 }),
    )
    chute.position.set(2.1, -0.4, 1.4)
    chute.rotation.z = -0.62
    this.scene.add(chute)

    const palette = ballColors(this.theme, BALL_COUNT)
    const sphere = new THREE.SphereGeometry(BALL_RADIUS, 24, 18)
    for (let i = 0; i < BALL_COUNT; i++) {
      const body = new CANNON.Body({ mass: 0.2, shape: new CANNON.Sphere(BALL_RADIUS) })
      this.placeBall(body)
      body.linearDamping = 0.05
      this.world.addBody(body)
      const mesh = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: new THREE.Color(palette[i]), roughness: 0.25 }))
      this.scene.add(mesh)
      this.balls.push({ body, mesh })
    }
    this.buildOpening()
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
    const shell = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.3, side: THREE.DoubleSide })
    this.top = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), shell)
    this.bottom = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shell)
    this.card = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.39),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 1 }),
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
    material.needsUpdate = true
    const chosen = this.balls[0]
    const color = (chosen.mesh.material as THREE.MeshStandardMaterial).color
    ;(this.top.material as THREE.MeshStandardMaterial).color.copy(color)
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
        const material = half.material as THREE.MeshStandardMaterial
        material.transparent = true
        material.opacity = fade
      }
    }
  }
}

registerScene('ball-machine', () => new BallMachineScene())