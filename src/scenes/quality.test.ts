import { describe, it, expect } from 'vitest'
import { chooseQuality } from './quality'

describe('chooseQuality', () => {
  it('gives a desktop with plenty of cores the full effects', () => {
    expect(chooseQuality({ coarsePointer: false, cores: 8, memoryGb: 16 })).toBe('high')
  })

  it('gives a phone the lighter set, since it has to hold a smooth frame rate', () => {
    expect(chooseQuality({ coarsePointer: true, cores: 8, memoryGb: 8 })).toBe('low')
  })

  it('gives a weak laptop the lighter set', () => {
    expect(chooseQuality({ coarsePointer: false, cores: 2, memoryGb: 4 })).toBe('low')
  })

  it('assumes capable hardware when the browser does not say', () => {
    expect(chooseQuality({ coarsePointer: false })).toBe('high')
  })
})
