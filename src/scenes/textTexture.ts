import type { Theme } from '../themes/themes'

const MIN_SCALE = 0.1

/** Splits a name over lines at spaces and shrinks the font if it still does not fit. */
export function fitText(
  text: string,
  maxWidth: number,
  measure: (s: string) => number,
): { lines: string[]; fontScale: number } {
  if (measure(text) <= maxWidth) return { lines: [text], fontScale: 1 }

  const words = text.split(/\s+/).filter((w) => w !== '')
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (current && measure(candidate) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  if (lines.length === 0) lines.push(text)

  const widest = Math.max(...lines.map(measure))
  const fontScale = widest <= maxWidth ? 1 : Math.max(MIN_SCALE, maxWidth / widest)
  return { lines, fontScale }
}

export interface TextureStyle {
  paper?: string
  ink?: string
  width?: number
  height?: number
  border?: boolean
}

/** Draws a name on a paper-colored canvas, to use as a texture. */
export function drawNameTexture(text: string, theme: Theme, style: TextureStyle = {}): HTMLCanvasElement {
  const width = style.width ?? 512
  const height = style.height ?? 320
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.fillStyle = style.paper ?? theme.colors.paper
  ctx.fillRect(0, 0, width, height)
  if (style.border !== false) {
    ctx.strokeStyle = theme.colors.accent
    ctx.lineWidth = 8
    ctx.strokeRect(12, 12, width - 24, height - 24)
  }

  const basePx = 84
  ctx.font = `bold ${basePx}px ${theme.fontFamily}`
  const { lines, fontScale } = fitText(text, width - 90, (s) => ctx.measureText(s).width)
  const px = basePx * fontScale
  ctx.font = `bold ${px}px ${theme.fontFamily}`
  ctx.fillStyle = style.ink ?? theme.colors.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lineHeight = px * 1.15
  const top = height / 2 - ((lines.length - 1) * lineHeight) / 2
  lines.forEach((line, i) => ctx.fillText(line, width / 2, top + i * lineHeight))
  return canvas
}
