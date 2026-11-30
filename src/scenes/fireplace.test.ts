import { describe, it, expect } from 'vitest'
import { sampleTextPoints } from './fireplace'

/** A fake canvas whose pixels are all transparent except the given (x, y) cells. */
function fakeCanvas(width: number, height: number, lit: [number, number][]): HTMLCanvasElement {
  const data = new Uint8ClampedArray(width * height * 4)
  for (const [x, y] of lit) data[(y * width + x) * 4 + 3] = 255
  return {
    width,
    height,
    getContext: () => ({ getImageData: () => ({ data, width, height }) }),
  } as unknown as HTMLCanvasElement
}

describe('sampleTextPoints', () => {
  it('returns the requested number of points, all inside the lit pixels and within 0..1', () => {
    const lit: [number, number][] = [[1, 1], [2, 1], [2, 2]]
    const points = sampleTextPoints(fakeCanvas(4, 4, lit), 50)
    expect(points).toHaveLength(50)
    for (const { x, y } of points) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(1)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(1)
      const cellX = Math.floor(x * 4)
      const cellY = Math.floor(y * 4)
      expect(lit.some(([lx, ly]) => lx === cellX && ly === cellY)).toBe(true)
    }
  })

  it('returns no points for an empty canvas', () => {
    expect(sampleTextPoints(fakeCanvas(4, 4, []), 20)).toEqual([])
  })

  it('returns no points when the canvas has no 2D context', () => {
    const canvas = { width: 4, height: 4, getContext: () => null } as unknown as HTMLCanvasElement
    expect(sampleTextPoints(canvas, 20)).toEqual([])
  })
})