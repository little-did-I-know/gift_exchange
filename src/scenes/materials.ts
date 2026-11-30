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

/** Dark stained wood: long grain streaks in the given colour, for mantels, floors and logs. */
export function woodTexture(color: string, seed: number, repeat: [number, number] = [1, 1]): THREE.CanvasTexture {
  return paintTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = color
      ctx.fillRect(0, 0, w, h)
      const random = seeded(seed)
      for (let i = 0; i < 160; i++) {
        const y = random() * h
        ctx.strokeStyle = `rgba(${random() > 0.4 ? '0,0,0' : '255,230,200'},${0.05 + random() * 0.12})`
        ctx.lineWidth = 0.6 + random() * 2.4
        ctx.beginPath()
        ctx.moveTo(0, y)
        for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + (random() - 0.5) * 2)
        ctx.stroke()
      }
    },
    { repeat },
  )
}

/** Weathered brick with mortar lines; used both as the colour map and as its own bump map. */
export function brickMap(seed: number, repeat: [number, number]): THREE.CanvasTexture {
  return paintTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#3a2a22'
      ctx.fillRect(0, 0, w, h)
      const random = seeded(seed)
      const rows = 8
      const cols = 4
      const bw = w / cols
      const bh = h / rows
      for (let row = 0; row < rows; row++) {
        for (let col = -1; col <= cols; col++) {
          const x = col * bw + (row % 2 ? bw / 2 : 0)
          const tone = 0.75 + random() * 0.4
          ctx.fillStyle = `rgb(${Math.round(128 * tone)},${Math.round(80 * tone)},${Math.round(64 * tone)})`
          ctx.fillRect(x + 4, row * bh + 4, bw - 8, bh - 8)
          for (let speck = 0; speck < 40; speck++) {
            ctx.fillStyle = `rgba(${random() > 0.5 ? '0,0,0' : '255,210,170'},${random() * 0.12})`
            ctx.fillRect(x + 4 + random() * (bw - 8), row * bh + 4 + random() * (bh - 8), 2 + random() * 5, 2 + random() * 3)
          }
        }
      }
    },
    { repeat },
  )
}

/** A darker (or lighter) copy of a CSS colour; light themes use it so pale surfaces don't blow out under studio lighting. */
export function shade(hex: string, factor: number): string {
  return new THREE.Color(hex).multiplyScalar(factor).getStyle()
}
