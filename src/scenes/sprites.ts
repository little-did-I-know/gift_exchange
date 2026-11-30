import * as THREE from 'three'

const cache = new Map<number, THREE.CanvasTexture>()

/** A soft round glow, white in the middle fading to transparent: the building block for flames, smoke, embers and dust. */
export function softDotTexture(size = 64): THREE.CanvasTexture {
  const cached = cache.get(size)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  cache.set(size, texture)
  return texture
}

/** Seeded pseudo-random numbers so procedural textures look the same on every device. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Draws into a fresh canvas and wraps it as a texture; colour textures are sRGB, data textures (bumps) are not. */
export function paintTexture(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: { srgb?: boolean; repeat?: [number, number] } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) paint(ctx, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  if (options.srgb !== false) texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  if (options.repeat) texture.repeat.set(...options.repeat)
  texture.anisotropy = 4
  return texture
}
