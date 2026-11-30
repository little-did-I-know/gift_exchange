import * as CANNON from 'cannon-es'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { backdropTexture, noiseTexture, paperTexture, shade } from './materials'
import { drawNameTexture } from './textTexture'
import { ThreeScene, clamp01, easeInOut, easeOut, span } from './threeBase'
import { registerScene } from './scene'
import { revealFilms } from './revealFilms'

const HAT_RADIUS = 1.5
const HAT_HEIGHT = 1.35
const SLIP_COUNT = 18
const WALL_SEGMENTS = 14
const FLUTTER_EVERY_SEC = 0.5
const BRIM_RADIUS = 2.45

/** Paper slips shuffle in a felt top hat; the chosen one is lifted out and unfolds to show the name. */
export class HatScene extends ThreeScene {
  private readonly world = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) })
  private readonly slips: { body: CANNON.Body; mesh: THREE.Mesh }[] = []
  private chosen: THREE.Mesh | null = null
  private flutterClock = 0

  protected build(): void {
    const { colors } = this.theme
    const light = this.isLightTheme()
    const backdropK = light ? 0.55 : 1
    this.camera.position.set(0, 4.6, 8.4)
    this.camera.lookAt(0, 1.4, 0)
    this.scene.environmentIntensity = light ? 0.4 : 0.4
    this.renderer.toneMappingExposure = 1.0
    if (this.bloom) {
      this.bloom.threshold = 1.0
      this.bloom.strength = light ? 0.12 : 0.3
    }

    const backdrop = new THREE.Mesh(
      new THREE.SphereGeometry(60, 32, 16),
      new THREE.MeshBasicMaterial({ map: backdropTexture(shade(colors.bg, backdropK), shade(colors.bgDeep, backdropK), colors.accent), side: THREE.BackSide, toneMapped: false }),
    )
    backdrop.position.y = 10
    this.scene.add(backdrop)

    this.scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(colors.bg), light ? 0.3 : 0.18))
    const key = new THREE.SpotLight(new THREE.Color(light ? '#ffffff' : '#fff0dc'), light ? 190 : 300, 40, 0.5, 0.85, 2)
    key.position.set(-4.5, 9, 5.5)
    key.target.position.set(0, 1.2, 0)
    this.scene.add(key, key.target)
    this.configureShadow(key)
    const rim = new THREE.DirectionalLight(new THREE.Color(colors.accent), light ? 0.3 : 0.9)
    rim.position.set(5, 5, -6)
    this.scene.add(rim)

    const cloth = new THREE.Mesh(
      new THREE.CircleGeometry(14, 64),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colors.bg).multiplyScalar(light ? 0.6 : 1),
        roughness: 0.92,
        bumpMap: noiseTexture(256, 4, 11, [6, 6]),
        bumpScale: 0.6,
        sheen: 1,
        sheenColor: new THREE.Color(colors.accent).multiplyScalar(0.1),
        sheenRoughness: 0.6,
      }),
    )
    cloth.rotation.x = -Math.PI / 2
    cloth.receiveShadow = true
    this.scene.add(cloth)

    this.scene.add(this.makeHat())
    this.buildPhysics()
    if (this.theme.id === 'holiday') this.addSnow()
  }

  private isLightTheme(): boolean {
    return new THREE.Color(this.theme.colors.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6
  }

  private makeHat(): THREE.Group {
    const group = new THREE.Group()
    const profile: THREE.Vector2[] = []
    // Brim: flat out to the edge, then a gentle roll upward, like a real top hat.
    profile.push(new THREE.Vector2(HAT_RADIUS + 0.02, 0.1))
    profile.push(new THREE.Vector2(2.0, 0.06))
    profile.push(new THREE.Vector2(BRIM_RADIUS - 0.12, 0.08))
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI
      profile.push(new THREE.Vector2(BRIM_RADIUS - 0.12 + Math.sin(a) * 0.12, 0.08 + (1 - Math.cos(a)) * 0.06 + (i / 8) * 0.07))
    }
    profile.push(new THREE.Vector2(2.0, 0.24))
    profile.push(new THREE.Vector2(HAT_RADIUS + 0.12, 0.18))
    // Crown: slightly flared, with a rounded top rim you can see into.
    profile.push(new THREE.Vector2(HAT_RADIUS + 0.1, 0.5))
    profile.push(new THREE.Vector2(HAT_RADIUS + 0.05, HAT_HEIGHT - 0.1))
    profile.push(new THREE.Vector2(HAT_RADIUS + 0.04, HAT_HEIGHT - 0.03))
    profile.push(new THREE.Vector2(HAT_RADIUS + 0.0, HAT_HEIGHT + 0.0))
    profile.push(new THREE.Vector2(HAT_RADIUS - 0.04, HAT_HEIGHT - 0.03))
    profile.push(new THREE.Vector2(HAT_RADIUS - 0.06, HAT_HEIGHT - 0.1))
    profile.push(new THREE.Vector2(HAT_RADIUS - 0.08, 0.2))
    profile.push(new THREE.Vector2(0.001, 0.2))

    const felt = new THREE.MeshPhysicalMaterial({
      color: 0x0e0e10,
      roughness: 0.82,
      sheen: 1,
      sheenColor: new THREE.Color(0x2e2e36),
      sheenRoughness: 0.45,
      bumpMap: noiseTexture(256, 2, 3, [10, 4]),
      bumpScale: 0.35,
      side: THREE.DoubleSide,
    })
    const hat = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), felt)
    hat.castShadow = true
    hat.receiveShadow = true
    group.add(hat)

    const bandColor = new THREE.Color(this.theme.colors.danger)
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(HAT_RADIUS + 0.115, HAT_RADIUS + 0.135, 0.34, 96, 1, true),
      new THREE.MeshPhysicalMaterial({ color: bandColor, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
    )
    band.position.y = 0.48
    band.castShadow = true
    group.add(band)

    const gold = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.theme.colors.accent), metalness: 1, roughness: 0.22 })
    const buckleOuter = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.42, 0.06, 3, 0.03), gold)
    const buckleInner = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.26, 0.08, 3, 0.02), new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.4 }))
    const buckle = new THREE.Group()
    buckle.add(buckleOuter, buckleInner)
    buckle.position.set(0, 0.48, HAT_RADIUS + 0.17)
    group.add(buckle)
    return group
  }

  private buildPhysics(): void {
    const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() })
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
    floor.position.y = 0.25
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

    // Each slip is a slightly curled sheet, so they catch the light at different angles as they tumble.
    const geometry = new THREE.PlaneGeometry(0.6, 0.4, 8, 1)
    const position = geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) position.setZ(i, position.getX(i) ** 2 * 0.9)
    geometry.computeVertexNormals()
    const paper = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.colors.paper),
      map: paperTexture(this.theme.colors.paper, this.theme.colors.ink, 5, true),
      roughness: 0.85,
      side: THREE.DoubleSide,
    })
    for (let i = 0; i < SLIP_COUNT; i++) {
      const body = new CANNON.Body({ mass: 0.1, shape: new CANNON.Box(new CANNON.Vec3(0.3, 0.02, 0.2)) })
      body.position.set((Math.random() - 0.5) * 1.4, 0.5 + i * 0.12, (Math.random() - 0.5) * 1.4)
      body.quaternion.setFromEuler(Math.random() * 3, Math.random() * 3, Math.random() * 3)
      body.linearDamping = 0.2
      body.angularDamping = 0.3
      this.world.addBody(body)
      const mesh = new THREE.Mesh(geometry, paper)
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.scene.add(mesh)
      this.slips.push({ body, mesh })
    }
  }

  protected onRevealStart(_giver: string, receiver: string): void {
    const texture = new THREE.CanvasTexture(drawNameTexture(receiver, this.theme))
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      color: 0x8c8c8c,
      roughness: 0.85,
    })
    this.chosen = new THREE.Mesh(new RoundedBoxGeometry(1, 0.625, 0.03, 3, 0.012), material)
    this.chosen.castShadow = true
    this.chosen.visible = false
    this.scene.add(this.chosen)
  }

  protected onRevealEnd(): void {
    if (!this.chosen) return
    this.scene.remove(this.chosen)
    this.chosen.geometry.dispose()
    const material = this.chosen.material as THREE.MeshStandardMaterial
    material.map?.dispose()
    material.dispose()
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
    chosen.position.set(0, 1.5 + rise * 1.1 + settle * 0.2, rise * 0.5 + settle * 1.9)
    chosen.rotation.set(
      (1 - settle) * -0.9 + Math.sin(t / 220) * 0.12 * (1 - settle),
      (1 - settle) * 2.2,
      (1 - settle) * 0.5,
    )
    const unfold = easeOut(span(t, 6000, 7500))
    const grow = 0.5 + settle * 0.5 + unfold * 0.75
    chosen.scale.set(grow, grow * (0.15 + 0.85 * unfold), 1)
    const fade = clamp01(1 - span(t, 8500, 9000))
    const material = chosen.material as THREE.MeshStandardMaterial
    material.transparent = true
    material.opacity = fade
  }
}

registerScene('hat', () => new HatScene(revealFilms.hat))
