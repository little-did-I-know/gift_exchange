import * as THREE from 'three'
import { paintTexture, seeded } from './sprites'

/** A grey noise map for bump or roughness: felt, cloth, brick and wood all start from this. */
export function noiseTexture(size: number, blur: number, seed: number, repeat: [number, number] = [1, 1]): THREE.CanvasTexture {
  return paintTexture(
    size,
    size,
    (ctx, w, h) => {
      const random = seeded(seed)
      const image = ctx.createImageData(w, h)
      for (let i = 0; i < w * h; i++) {
        const v = 110 + random() * 60
        image.data.set([v, v, v, 255], i * 4)
      }
      ctx.putImageData(image, 0, 0)
      if (blur > 0) {
        ctx.filter = `blur(${blur * 0.4}px)`
        ctx.globalAlpha = 0.6
        ctx.drawImage(ctx.canvas, 0, 0)
        ctx.filter = 'none'
        ctx.globalAlpha = 1
      }
    },
    { srgb: false, repeat },
  )
}

/** Full-surround backdrop: a soft vertical gradient with out-of-focus lights, like a shallow depth-of-field photograph. */
export function backdropTexture(top: string, bottom: string, glow: string): THREE.CanvasTexture {
  const texture = paintTexture(1024, 512, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, bottom)
    gradient.addColorStop(0.55, top)
    gradient.addColorStop(1, bottom)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    const random = seeded(7)
    for (let i = 0; i < 46; i++) {
      const x = random() * w
      const y = h * (0.3 + random() * 0.3)
      const r = 10 + random() * 34
      const bokeh = ctx.createRadialGradient(x, y, 0, x, y, r)
      bokeh.addColorStop(0, hexWithAlpha(glow, 0.22))
      bokeh.addColorStop(0.8, hexWithAlpha(glow, 0.12))
      bokeh.addColorStop(1, hexWithAlpha(glow, 0))
      ctx.fillStyle = bokeh
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

/** Paper with fibres and, optionally, a few lines of faint handwriting so the slips look written on. */
export function paperTexture(paper: string, ink: string, seed: number, handwriting: boolean): THREE.CanvasTexture {
  return paintTexture(256, 170, (ctx, w, h) => {
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
    const random = seeded(seed)
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? '255,255,255' : '120,100,70'},${0.03 + random() * 0.05})`
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1)
    }
    if (handwriting) {
      ctx.strokeStyle = hexWithAlpha(ink, 0.5)
      ctx.lineWidth = 2.2
      ctx.lineCap = 'round'
      for (let line = 0; line < 2; line++) {
        const y = h * (0.42 + line * 0.22)
        ctx.beginPath()
        ctx.moveTo(w * 0.18, y)
        for (let x = w * 0.18; x < w * (0.62 + random() * 0.2); x += 9) ctx.lineTo(x, y + (random() - 0.5) * 11)
        ctx.stroke()
      }
    }
  })
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const color = new THREE.Color(hex)
  return `rgba(${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)},${alpha})`
}
