import { describe, it, expect } from 'vitest'
import { graphemeLength, truncateGraphemes } from './graphemes'

const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'

describe('graphemes', () => {
  it('counts a multi-part emoji as one character', () => {
    expect(graphemeLength(family)).toBe(1)
    expect(graphemeLength('Zo\u00EB')).toBe(3)
    expect(graphemeLength('e\u0301')).toBe(1)
  })

  it('truncates without splitting a character', () => {
    const cut = truncateGraphemes(family.repeat(5), 3)
    expect(cut).toBe(family.repeat(3))
    expect(graphemeLength(cut)).toBe(3)
  })

  it('leaves short text alone', () => {
    expect(truncateGraphemes('Sam', 30)).toBe('Sam')
  })
})