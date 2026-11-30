import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Theme } from '../themes/themes'
import { detectQuality } from './quality'
import type { Quality } from './quality'
import { softDotTexture } from './sprites'
import { REVEAL_MS } from './scene'
import type { Scene } from './scene'
import { RevealFilm } from './revealFilm'
import type { FilmOptions } from './revealFilm'

const MAX_FRAME_SEC = 0.05
const MAX_PIXEL_RATIO = 2

/** Clamps rogue super-bright or invalid pixels before bloom, which would otherwise smear one bad pixel across the whole frame. */
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      bool bad = !(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b);
      gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(min(c.rgb, vec3(4.0)), c.a);
    }`,
}

/** Vignette and fine film grain, applied after tone mapping so the picture feels photographed rather than rendered. */
const FinishShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, time: { value: 0 }, vignette: { value: 0.45 }, grain: { value: 0.035 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float grain; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5)) * 1.25;
      c.rgb *= 1.0 - vignette * smoothstep(0.35, 1.0, d);
      c.rgb += (hash(vUv * 1200.0) - 0.5) * grain;
      gl_FragColor = c;
    }`,
}

/**
 * Shared three.js plumbing: renderer, camera, resize, the frame loop, and a
 * reveal timeline. Subclasses build the set and animate it from tick().
 * The chosen name is always decided before the scene runs; the scene only stages it.
 */
export abstract class ThreeScene implements Scene {
  protected readonly scene = new THREE.Scene()
  protected readonly camera = new THREE.PerspectiveCamera(40, 16 / 10, 0.1, 200)
  protected renderer!: THREE.WebGLRenderer
  protected quality: Quality = 'high'
  /** Glow on bright things; scenes tune strength and threshold. Absent on the light quality tier. */
  protected bloom: UnrealBloomPass | null = null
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
  private composer: EffectComposer | null = null
  private finishPass: ShaderPass | null = null
  private film?: RevealFilm

  constructor(private readonly filmOptions?: FilmOptions) {}

  mount(container: HTMLElement, theme: Theme): void {
    this.container = container
    this.theme = theme
    this.quality = detectQuality()
    this.renderer = new THREE.WebGLRenderer({ antialias: this.quality === 'low', alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? MAX_PIXEL_RATIO : 1.5))
    this.renderer.setClearColor(new THREE.Color(theme.colors.bgDeep))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.addEnvironment()
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    container.append(this.renderer.domElement)
    if (this.filmOptions) this.film = new RevealFilm(container, this.filmOptions, theme)

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(container)
    this.resize()

    this.build()
    this.setUpComposer()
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
    this.film?.start(receiver)
    this.revealT = Math.max(0, startOffsetMs)
    this.updateFilm()
    // Pose the set now: while paused tick() is skipped, and a late joiner would see an empty stage.
    this.tick(0, this.revealT)
    return new Promise((resolve) => {
      this.finish = resolve
    })
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    this.film?.setPaused(paused)
  }

  dispose(): void {
    cancelAnimationFrame(this.frameId)
    this.film?.dispose()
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
    this.scene.environment?.dispose()
    this.composer?.dispose()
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
    const material = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.11,
      map: softDotTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      sizeAttenuation: true,
    })
    this.snow = new THREE.Points(geometry, material)
    this.scene.add(this.snow)
  }

  /** Studio-style image-based lighting, generated in code: gives glass, metal and lacquer something to reflect. */
  private addEnvironment(): void {
    const generator = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.45
    generator.dispose()
  }

  private setUpComposer(): void {
    if (this.quality !== 'high') return
    const size = this.renderer.getSize(new THREE.Vector2())
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(this.renderer, target)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.composer.addPass(new ShaderPass(SanitizeShader))
    this.bloom = new UnrealBloomPass(size, 0.35, 0.7, 0.85)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.finishPass = new ShaderPass(FinishShader)
    this.composer.addPass(this.finishPass)
  }

  /** How dark the frame edges get and how much film grain shows; light scenes want a gentler vignette. */
  protected setFinish(vignette: number, grain: number): void {
    if (!this.finishPass) return
    this.finishPass.uniforms.vignette.value = vignette
    this.finishPass.uniforms.grain.value = grain
  }

  /** Shadow-casting light with a map sized for the device. */
  protected configureShadow(light: THREE.DirectionalLight | THREE.SpotLight | THREE.PointLight, extent = 6): void {
    light.castShadow = true
    const size = this.quality === 'high' ? 2048 : 1024
    light.shadow.mapSize.set(size, size)
    light.shadow.bias = -0.0004
    light.shadow.normalBias = 0.02
    light.shadow.radius = 4
    if (light instanceof THREE.DirectionalLight) {
      Object.assign(light.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 0.5, far: 40 })
    }
  }

  private endReveal(): void {
    this.revealT = -1
    this.updateFilm()
    this.onRevealEnd()
    this.finish?.()
    this.finish = null
  }

  private resize(): void {
    if (!this.container) return
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(width, height, false)
    this.composer?.setSize(width, height)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  private updateFilm(): void {
    if (!this.film) return
    this.film.update(this.revealT)
    this.renderer.domElement.hidden = this.film.visible
  }

  private readonly loop = (time: number): void => {
    const elapsed = Math.max(0, (time - this.lastTime) / 1000)
    const dt = Math.min(MAX_FRAME_SEC, elapsed)
    this.lastTime = time
    if (!this.paused) {
      if (this.revealT >= 0) {
        this.revealT += (this.film ? elapsed : dt) * 1000
        if (this.revealT >= REVEAL_MS) this.endReveal()
      }
      this.tick(dt, this.revealT)
      this.fallSnow(dt)
    }
    this.updateFilm()
    if (this.renderer.domElement.hidden) {
      this.frameId = requestAnimationFrame(this.loop)
      return
    }
    if (this.composer) {
      if (this.finishPass) this.finishPass.uniforms.time.value = (time % 1000) / 1000
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.camera)
    }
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
