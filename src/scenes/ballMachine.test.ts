import { describe, it, expect } from 'vitest'
import { ballColors } from './ballMachine'
import { getTheme } from '../themes/themes'

const isGray = (hex: string) => /^#([0-9a-f]{2})\1\1$/i.test(hex)

describe('ballColors', () => {
  it('returns one color per ball', () => {
    expect(ballColors(getTheme('game-show'), 14)).toHaveLength(14)
  })

  it('is all grayscale for the Minimal theme', () => {
    const colors = ballColors(getTheme('minimal'), 12)
    expect(colors.every(isGray)).toBe(true)
  })

  it('is colorful for the Game Show theme', () => {
    const colors = ballColors(getTheme('game-show'), 12)
    expect(colors.every(isGray)).toBe(false)
    expect(new Set(colors).size).toBeGreaterThan(3)
  })
})