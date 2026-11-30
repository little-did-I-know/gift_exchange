import type { SceneId } from '../session/state'
import type { Theme } from '../themes/themes'
import { Fallback2dScene } from './fallback2d'

/** How long one pairing reveal runs. Must be shorter than the host step length. */
export const REVEAL_MS = 9000

export interface Scene {
  mount(container: HTMLElement, theme: Theme): void
  showIdle(): void
  /** Stages the reveal of an already-decided pairing. startOffsetMs jumps ahead for late joiners. */
  reveal(giver: string, receiver: string, startOffsetMs: number): Promise<void>
  setPaused(paused: boolean): void
  dispose(): void
}

export interface SceneOptions {
  webgl: boolean
  reducedMotion: boolean
}

export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

const factories: Partial<Record<SceneId, () => Scene>> = {}

/** Registers a 3D scene so the factory can build it. */
export function registerScene(id: SceneId, make: () => Scene): void {
  factories[id] = make
}

export function createScene(id: SceneId, options: SceneOptions): Scene {
  const make = factories[id]
  if (!options.webgl || options.reducedMotion || !make) return new Fallback2dScene()
  return make()
}
