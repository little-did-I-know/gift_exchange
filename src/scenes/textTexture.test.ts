import { describe, it, expect } from 'vitest'
import { fitText } from './textTexture'

const measure = (perChar: number) => (s: string) => [...s].length * perChar

describe('fitText', () => {
  it('leaves a short name alone', () => {
    expect(fitText('Jordan', 400, measure(20))).toEqual({ lines: ['Jordan'], fontScale: 1 })
  })

  it('wraps a long name at spaces when that makes it fit', () => {
    const result = fitText('Alexandria Montgomery', 300, measure(20))
    expect(result.lines).toEqual(['Alexandria', 'Montgomery'])
    expect(result.fontScale).toBe(1)
  })

  it('shrinks a 20 character single word so it stays inside the width', () => {
    const name = 'W'.repeat(20)
    const result = fitText(name, 100, measure(30))
    const widest = Math.max(...result.lines.map(measure(30)))
    expect(widest * result.fontScale).toBeLessThanOrEqual(100)
    expect(result.lines.length).toBeGreaterThan(0)
  })

  it('handles emoji without throwing', () => {
    const result = fitText('\u{1F381}\u{1F381}\u{1F381}', 100, measure(20))
    expect(result.lines).toEqual(['\u{1F381}\u{1F381}\u{1F381}'])
  })

  it('never returns empty lines for non-empty input', () => {
    expect(fitText('x', 10, measure(50)).lines.length).toBeGreaterThan(0)
  })
})
