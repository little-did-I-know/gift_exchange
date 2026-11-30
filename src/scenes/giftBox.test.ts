import { describe, it, expect } from 'vitest'
import { shakeAngle } from './giftBox'

describe('shakeAngle', () => {
  it('is zero before the shake starts', () => {
    expect(shakeAngle(0)).toBe(0)
    expect(shakeAngle(900)).toBe(0)
  })

  it('moves the box during the shake window', () => {
    expect(shakeAngle(1100)).not.toBe(0)
    expect(shakeAngle(1500)).not.toBe(0)
  })

  it('is zero after the shake ends', () => {
    expect(shakeAngle(2500)).toBe(0)
    expect(shakeAngle(8000)).toBe(0)
  })

  it('stays within a gentle angle', () => {
    for (let t = 1000; t < 2400; t += 7) expect(Math.abs(shakeAngle(t))).toBeLessThanOrEqual(0.15)
  })
})