import * as CANNON from 'cannon-es'
import * as THREE from 'three'
import { drawNameTexture } from './textTexture'
import { ThreeScene, clamp01, easeInOut, easeOut, span } from './threeBase'
import { registerScene } from './scene'

const HAT_RADIUS = 1.5
const HAT_HEIGHT = 1.2
const SLIP_COUNT = 18
const WALL_SEGMENTS = 14
const FLUTTER_EVERY_SEC = 0.5

/** Paper slips shuffle in a top hat; the chosen one is lifted out and unfolds to show the name. */
export class HatScene extends ThreeScene {
  private readonly world = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) })
  private readonly slips: { body: CANNON.Body; mesh: THREE.Mesh }[] = []
  private chosen: THREE.Mesh | null = null
  private flutterClock = 0

  protected build(): void {
    const { colors } = this.theme
    this.camera.position.set(0, 2.6, 7)
    this.camera.lookAt(0, 1.3, 0)

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.7))
    const key = new THREE.PointLight(new THREE.Color(colors.accent), 90, 40)
    key.position.set(3, 6, 5)
    this.scene.add(key)

    const table = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.bg), roughness: 0.9 }),
    )
    table.rotation.x = -Math.PI / 2
    this.scene.add(table)

    this.scene.add(this.makeHat())
    this.buildPhysics()
    if (this.theme.id === 'holiday') this.addSnow()
  }

  private makeHat(): THREE.Group {
    const group = new THREE.Group()
    const profile = [
      new THREE.Vector2(2.3, 0),
      new THREE.Vector2(2.3, 0.07),
      new THREE.Vector2(HAT_RADIUS + 0.1, 0.07),
      new THREE.Vector2(HAT_RADIUS + 0.1, HAT_HEIGHT),
      new THREE.Vector2(HAT_RADIUS, HAT_HEIGHT),
      new THREE.Vector2(HAT_RADIUS, 0.1),
      new THREE.Vector2(0, 0.1),
    ]
    const hat = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 48),
      new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.45, side: THREE.DoubleSide }),
    )
    group.add(hat)
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(HAT_RADIUS + 0.12, HAT_RADIUS + 0.12, 0.3, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(this.theme.colors.danger), roughness: 0.6 }),
    )
    band.position.y = 0.35
    group.add(band)
    return group
  }

  private buildPhysics(): void {
    const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() })
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
    floor.position.y = 0.1
    this.world.addBody(floor)

    const segment = (2 * Math.PI * HAT_RADIUS) / WALL_SEGMENTS
    for (let i = 0; i < WALL_SEGMENTS; i++) {
      const angle = (i / WALL_SEGMENTS) * Math.PI * 2
      const half = new CANNON.Vec3(segment / 2 + 0.05, HAT_HEIGHT, 0.1)
      const wall = new CANNON.Body({ mass: 0, shape: new CANNON.Box(half) })
      wall.position.set(Math.cos(angle) * HAT_RADIUS, HAT_HEIGHT, Math.sin(angle) * HAT_RADIUS)
      wall.quaternion.setFromEuler(0, -angle + Math.PI / 2, 0)
      this.world.addBody(wall)
    }

    const paper = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.theme.colors.paper), side: THREE.DoubleSide })
    for (let i = 0; i < SLIP_COUNT; i++) {
      const body = new CANNON.Body({ mass: 0.1, shape: new CANNON.Box(new CANNON.Vec3(0.3, 0.02, 0.2)) })
      body.position.set((Math.random() - 0.5) * 1.4, 0.4 + i * 0.12, (Math.random() - 0.5) * 1.4)
      body.quaternion.setFromEuler(Math.random() * 3, Math.random() * 3, Math.random() * 3)
      body.linearDamping = 0.2
      body.angularDamping = 0.3
      this.world.addBody(body)
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.4), paper)
      this.scene.add(mesh)
      this.slips.push({ body, mesh })
    }
  }

  protected onRevealStart(_giver: string, receiver: string): void {
    const texture = new THREE.CanvasTexture(drawNameTexture(receiver, this.theme))
    texture.colorSpace = THREE.SRGBColorSpace
    const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.theme.colors.paper) })
    const face = new THREE.MeshStandardMaterial({ map: texture })
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z. The name goes on +z, which faces the camera.
    this.chosen = new THREE.Mesh(new THREE.BoxGeometry(1, 0.625, 0.03), [edge, edge, edge, edge, face, face])
    this.chosen.visible = false
    this.scene.add(this.chosen)
  }

  protected onRevealEnd(): void {
    if (!this.chosen) return
    this.scene.remove(this.chosen)
    this.chosen.geometry.dispose()
    for (const material of this.chosen.material as THREE.MeshStandardMaterial[]) {
      material.map?.dispose()
      material.dispose()
    }
    this.chosen = null
  }

  protected tick(dt: number, revealT: number): void {
    this.flutterClock += dt
    if (this.flutterClock > FLUTTER_EVERY_SEC) {
      this.flutterClock = 0
      for (let i = 0; i < 4; i++) {
        const slip = this.slips[Math.floor(Math.random() * this.slips.length)]
        slip.body.velocity.set((Math.random() - 0.5) * 2, 7 + Math.random() * 3, (Math.random() - 0.5) * 2)
        slip.body.angularVelocity.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4)
      }
    }
    this.world.step(1 / 60, dt, 3)
    for (const { body, mesh } of this.slips) {
      mesh.position.set(body.position.x, body.position.y, body.position.z)
      mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w)
    }
    if (revealT >= 0 && this.chosen) this.animateChosen(revealT)
  }

  /** Timeline (ms): 1500-4000 rise from the hat, 4000-6000 turn to face us, 6000-7500 unfold, hold, fade at 8500. */
  private animateChosen(t: number): void {
    const chosen = this.chosen as THREE.Mesh
    chosen.visible = t > 1500
    const rise = easeInOut(span(t, 1500, 4000))
    const settle = easeOut(span(t, 4000, 6000))
    chosen.position.set(0, 1.3 + rise * 0.9 + settle * 0.1, rise * 0.6 + settle * 1.6)
    chosen.rotation.set(
      (1 - settle) * -0.9 + Math.sin(t / 220) * 0.12 * (1 - settle),
      (1 - settle) * 2.2,
      (1 - settle) * 0.5,
    )
    const unfold = easeOut(span(t, 6000, 7500))
    const grow = 0.5 + settle * 0.5 + unfold * 0.8
    chosen.scale.set(grow, grow * (0.15 + 0.85 * unfold), 1)
    const fade = clamp01(1 - span(t, 8500, 9000))
    for (const material of chosen.material as THREE.MeshStandardMaterial[]) {
      material.transparent = true
      material.opacity = fade
    }
  }
}

registerScene('hat', () => new HatScene())