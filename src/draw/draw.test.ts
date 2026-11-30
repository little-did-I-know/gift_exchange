import { describe, it, expect } from 'vitest'
import { computeDraw, validateSetup, MAX_NAME_LENGTH } from './draw'
import type { Person, Setup } from './types'

const mulberry32 = (seed: number) => () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const people = (names: string[]): Person[] => names.map((name, i) => ({ id: String.fromCharCode(97 + i), name }))
const six = people(['Ann', 'Ben', 'Cy', 'Di', 'Ed', 'Flo'])

describe('computeDraw', () => {
  it('honors every rule across many seeds', () => {
    const setup: Setup = { people: six, blocked: [['a', 'b'], ['c', 'd']] }
    for (let seed = 1; seed <= 100; seed++) {
      const result = computeDraw(setup, mulberry32(seed))
      expect(result).toHaveLength(6)
      expect(new Set(result.map((r) => r.giverId)).size).toBe(6)
      expect(new Set(result.map((r) => r.receiverId)).size).toBe(6)
      for (const { giverId, receiverId } of result) {
        expect(giverId).not.toBe(receiverId)
        for (const [x, y] of setup.blocked) {
          const pair = [giverId, receiverId]
          expect(pair.includes(x) && pair.includes(y)).toBe(false)
        }
      }
    }
  })

  it('is deterministic for a fixed random source', () => {
    const setup: Setup = { people: six, blocked: [] }
    expect(computeDraw(setup, mulberry32(7))).toEqual(computeDraw(setup, mulberry32(7)))
  })

  it('uses the secure random source by default', () => {
    const result = computeDraw({ people: six, blocked: [] })
    expect(result).toHaveLength(6)
  })

  it('throws when the setup is infeasible', () => {
    const setup: Setup = { people: people(['A', 'B', 'C']), blocked: [['a', 'b']] }
    expect(() => computeDraw(setup)).toThrow()
  })
})

describe('validateSetup', () => {
  it('accepts a normal setup', () => {
    expect(validateSetup({ people: six, blocked: [] })).toEqual({ ok: true })
  })

  it('rejects fewer than 3 people', () => {
    const r = validateSetup({ people: people(['A', 'B']), blocked: [] })
    expect(r).toMatchObject({ ok: false, code: 'too-few' })
  })

  it('rejects more than 30 people', () => {
    const many = people(Array.from({ length: 31 }, (_, i) => `P${i}`))
    expect(validateSetup({ people: many, blocked: [] })).toMatchObject({ ok: false, code: 'too-many' })
  })

  it('rejects duplicate names ignoring case and spaces', () => {
    const r = validateSetup({ people: people(['Sam', ' sam ', 'Cy']), blocked: [] })
    expect(r).toMatchObject({ ok: false, code: 'duplicate-name' })
  })

  it('rejects empty names', () => {
    const r = validateSetup({ people: people(['Sam', '  ', 'Cy']), blocked: [] })
    expect(r).toMatchObject({ ok: false, code: 'empty-name' })
  })

  it('rejects names over the length limit', () => {
    const long = 'x'.repeat(MAX_NAME_LENGTH + 1)
    const r = validateSetup({ people: people([long, 'B', 'C']), blocked: [] })
    expect(r).toMatchObject({ ok: false, code: 'name-too-long' })
  })

  it('rejects blocked pairs that name unknown people', () => {
    const r = validateSetup({ people: six, blocked: [['a', 'zzz']] })
    expect(r).toMatchObject({ ok: false, code: 'unknown-person' })
  })

  it('names the conflicting people when 3 people have one blocked pair', () => {
    const r = validateSetup({ people: people(['Ann', 'Ben', 'Cy']), blocked: [['a', 'b']] })
    expect(r).toMatchObject({ ok: false, code: 'infeasible' })
    if (!r.ok) {
      expect(r.message).toContain('Ann')
      expect(r.message).toContain('Ben')
    }
  })

  it('names a person who is blocked from everyone', () => {
    const r = validateSetup({
      people: people(['Ann', 'Ben', 'Cy', 'Di']),
      blocked: [['a', 'b'], ['a', 'c'], ['a', 'd']],
    })
    expect(r).toMatchObject({ ok: false, code: 'infeasible' })
    if (!r.ok) expect(r.names).toContain('Ann')
  })

  it('allows two people to buy for each other', () => {
    expect(validateSetup({ people: people(['A', 'B', 'C', 'D']), blocked: [] })).toEqual({ ok: true })
  })
})
