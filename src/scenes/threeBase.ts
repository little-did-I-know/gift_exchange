import * as THREE from 'three'
import type { Theme } from '../themes/themes'
import { REVEAL_MS } from './scene'
import type { Scene } from './scene'

const MAX_FRAME_SEC = 0.05

/**
 * Shared three.js plumbing: renderer, camera, resize, the frame loop, and a
 * reveal timeline. Subclasses build the set and animate it from tick().
 * The chosen name is always decided before the scene runs; the scene only stages it.
 */
export abstract class ThreeScene implements Scene {
  protected readonly scene = new THREE.Scene()
  protected readonly camera = new THREE.PerspectiveCamera(40, 16 / 10, 0.1, 200)
  protected renderer!: THREE.WebGLRenderer
  protected theme!: Theme
  /** Milliseconds into the current reveal, or -1 when idle. */
  protected revealT = -1
  protected paused = false

  private container: HTMLElement | null = null
  private frameId = 0
  private lastTime = 0
  private observer: ResizeObserver | null = null
  private finish: (() => void) | null = null
  private snow: THREE.Points | null = null

  mount(container: HTMLElement, theme: Theme): void {
    this.container = container
    this.theme = theme
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(new THREE.Color(theme.colors.bgDeep))
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    container.append(this.renderer.domElement)

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(container)
    this.resize()

    this.build()
    this.lastTime = performance.now()
    this.frameId = requestAnimationFrame(this.loop)
  }

  /** Creates the lights, set and bodies. Called once after mount. */
  protected abstract build(): void
  /** Called every frame. dt is seconds; revealT is the reveal clock in ms, or -1 when idle. */
  protected abstract tick(dt: number, revealT: number): void
  /** Called when a reveal begins, before the first tick of it. */
  protected abstract onRevealStart(giver: string, receiver: string): void
  /** Called when a reveal ends; put the set back to its idle state. */
  protected abstract onRevealEnd(): void

  showIdle(): void {
    if (this.revealT >= 0) this.endReveal()
  }

  reveal(giver: string, receiver: string, startOffsetMs: number): Promise<void> {
    if (this.revealT >= 0) this.endReveal()
    this.onRevealStart(giver, receiver)
    this.revealT = Math.max(0, startOffsetMs)
    // Pose the set now: while paused tick() is skipped, and a late joiner would see an empty stage.
    this.tick(0, this.revealT)
    return new Promise((resolve) => {
      this.finish = resolve
    })
  }

  setPaused(paused: boolean): void {
    this.paused = paused
  }

  dispose(): void {
    cancelAnimationFrame(this.frameId)
    this.observer?.disconnect()
    this.finish?.()
    this.finish = null
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      mesh.geometry?.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose()
        material.dispose()
      }
    })
    this.renderer?.dispose()
    this.renderer?.domElement.remove()
    this.container = null
  }

  /** Falling snow, shared by the winter scenes. */
  protected addSnow(count = 260): void {
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 16
      positions[i * 3 + 1] = Math.random() * 9
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const material = new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.8 })
    this.snow = new THREE.Points(geometry, material)
    this.scene.add(this.snow)
  }

  private endReveal(): void {
    this.revealT = -1
    this.onRevealEnd()
    this.finish?.()
    this.finish = null
  }

  private resize(): void {
    if (!this.container) return
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  private readonly loop = (time: number): void => {
    const dt = Math.min(MAX_FRAME_SEC, (time - this.lastTime) / 1000)
    this.lastTime = time
    if (!this.paused) {
      if (this.revealT >= 0) {
        this.revealT += dt * 1000
        if (this.revealT >= REVEAL_MS) this.endReveal()
      }
      this.tick(dt, this.revealT)
      this.fallSnow(dt)
    }
    this.renderer.render(this.scene, this.camera)
    this.frameId = requestAnimationFrame(this.loop)
  }

  private fallSnow(dt: number): void {
    if (!this.snow) return
    const attr = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) - dt * (0.4 + (i % 7) * 0.08)
      if (y < -1) y = 9
      attr.setY(i, y)
      attr.setX(i, attr.getX(i) + Math.sin(i * 0.37 + y * 1.3) * dt * 0.15)
    }
    attr.needsUpdate = true
  }
}

export const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2)
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 3)
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
/** Progress 0..1 of t through the window [from, to]. */
export const span = (t: number, from: number, to: number) => clamp01((t - from) / (to - from))