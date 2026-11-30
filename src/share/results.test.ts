import { describe, it, expect } from 'vitest'
import { buildResultsLink, decodeResults, encodeResults, MAX_LINK_LENGTH, resultsAsText } from './results'
import type { Assignment, Person } from '../draw/types'

const people: Person[] = [
  { id: 'a', name: 'Zoë 🎁' },
  { id: 'b', name: "O'Brien" },
  { id: 'c', name: '<b>Tag</b>' },
]
const assignments: Assignment[] = [
  { giverId: 'a', receiverId: 'b' },
  { giverId: 'b', receiverId: 'c' },
  { giverId: 'c', receiverId: 'a' },
]

describe('results codec', () => {
  it('round trips names and pairings, including unicode and markup', () => {
    const decoded = decodeResults(encodeResults(people, assignments))
    expect(decoded).not.toBeNull()
    const names = decoded!.people.map((p) => p.name)
    expect(names).toEqual(['Zoë 🎁', "O'Brien", '<b>Tag</b>'])
    const nameOf = new Map(decoded!.people.map((p) => [p.id, p.name]))
    const pairs = decoded!.assignments.map((a) => `${nameOf.get(a.giverId)}>${nameOf.get(a.receiverId)}`)
    expect(pairs).toEqual(["Zoë 🎁>O'Brien", "O'Brien><b>Tag</b>", '<b>Tag</b>>Zoë 🎁'])
  })

  it('returns null for garbage input', () => {
    expect(decodeResults('garbage')).toBeNull()
    expect(decodeResults('')).toBeNull()
  })

  it('returns null when pair indexes are out of range', () => {
    const forged = encodeResults(people, [{ giverId: 'a', receiverId: 'zzz' }])
    expect(decodeResults(forged)).toBeNull()
  })

  it('renders plain text one pairing per line', () => {
    expect(resultsAsText(people, assignments).split('\n')).toEqual([
      "Zoë 🎁 -> O'Brien",
      "O'Brien -> <b>Tag</b>",
      '<b>Tag</b> -> Zoë 🎁',
    ])
  })

  it('keeps 30 long names under the link limit or falls back to text', () => {
    const many: Person[] = Array.from({ length: 30 }, (_, i) => ({
      id: `p${i}`,
      name: `${String.fromCharCode(65 + (i % 26))}${'q7x9'.repeat(5)}`.slice(0, 20),
    }))
    const pairs: Assignment[] = many.map((p, i) => ({ giverId: p.id, receiverId: many[(i + 1) % 30].id }))
    const result = buildResultsLink('https://example.github.io/gift/', many, pairs)
    if (result.kind === 'link') {
      expect(result.url.length).toBeLessThanOrEqual(MAX_LINK_LENGTH)
      expect(result.url.startsWith('https://example.github.io/gift/#/results/')).toBe(true)
    } else {
      expect(result.text.split('\n')).toHaveLength(30)
    }
  })

  it('falls back to text when the link would be too long', () => {
    const many: Person[] = Array.from({ length: 30 }, (_, i) => ({
      id: `p${i}`,
      name: Array.from({ length: 20 }, (_, k) => String.fromCodePoint(0x4e00 + ((i * 131 + k * 977) % 5000))).join(''),
    }))
    const pairs: Assignment[] = many.map((p, i) => ({ giverId: p.id, receiverId: many[(i + 1) % 30].id }))
    const result = buildResultsLink('https://example.github.io/gift/', many, pairs)
    expect(result.kind).toBe('text')
  })
})

describe('results link theme', () => {
  it('round trips the theme', () => {
    expect(decodeResults(encodeResults(people, assignments, 'pastel'))?.themeId).toBe('pastel')
  })

  it('still decodes links made without a theme', () => {
    const decoded = decodeResults(encodeResults(people, assignments))
    expect(decoded).not.toBeNull()
    expect(decoded?.themeId).toBeUndefined()
  })

  it('carries the theme into a built link', () => {
    const result = buildResultsLink('https://x.test/', people, assignments, 'game-show')
    expect(result.kind).toBe('link')
    if (result.kind === 'link') {
      const fragment = result.url.split('#/results/')[1]
      expect(decodeResults(fragment)?.themeId).toBe('game-show')
    }
  })
})