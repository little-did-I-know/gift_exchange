import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { Assignment, Person } from '../draw/types'

export const MAX_LINK_LENGTH = 2000

export interface DecodedResults {
  people: Person[]
  assignments: Assignment[]
  /** The theme the draw was run with, when the link carries one. */
  themeId?: string
}

export type ResultsLink = { kind: 'link'; url: string } | { kind: 'text'; text: string }

type Payload = [string[], [number, number][]] | [string[], [number, number][], string]

/** Compresses names, pairings and the theme into a string that is safe inside a URL fragment. */
export function encodeResults(
  people: readonly Person[],
  assignments: readonly Assignment[],
  themeId?: string,
): string {
  const indexOf = new Map(people.map((p, i) => [p.id, i]))
  const pairs: [number, number][] = assignments.map((a) => [
    indexOf.get(a.giverId) ?? -1,
    indexOf.get(a.receiverId) ?? -1,
  ])
  const names = people.map((p) => p.name)
  const payload: Payload = themeId ? [names, pairs, themeId] : [names, pairs]
  return compressToEncodedURIComponent(JSON.stringify(payload))
}

const isIndex = (value: unknown, length: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < length

/** Returns the decoded results, or null if the fragment is not valid results data. */
export function decodeResults(fragment: string): DecodedResults | null {
  try {
    const json = decompressFromEncodedURIComponent(fragment)
    if (!json) return null
    const data: unknown = JSON.parse(json)
    if (!Array.isArray(data) || (data.length !== 2 && data.length !== 3)) return null
    const [names, pairs, themeId] = data as [unknown, unknown, unknown]
    if (!Array.isArray(names) || !names.every((n) => typeof n === 'string')) return null
    if (!Array.isArray(pairs)) return null
    if (themeId !== undefined && typeof themeId !== 'string') return null
    const people = (names as string[]).map((name, i) => ({ id: `p${i}`, name }))
    const assignments: Assignment[] = []
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2) return null
      const [giver, receiver] = pair as [unknown, unknown]
      if (!isIndex(giver, people.length) || !isIndex(receiver, people.length)) return null
      assignments.push({ giverId: `p${giver}`, receiverId: `p${receiver}` })
    }
    return themeId === undefined ? { people, assignments } : { people, assignments, themeId }
  } catch {
    return null
  }
}

export function resultsAsText(people: readonly Person[], assignments: readonly Assignment[]): string {
  const nameOf = new Map(people.map((p) => [p.id, p.name]))
  return assignments.map((a) => `${nameOf.get(a.giverId)} -> ${nameOf.get(a.receiverId)}`).join('\n')
}

/** A shareable link, or the plain list when the link would be too long to send. */
export function buildResultsLink(
  baseUrl: string,
  people: readonly Person[],
  assignments: readonly Assignment[],
  themeId?: string,
): ResultsLink {
  const url = `${baseUrl}#/results/${encodeResults(people, assignments, themeId)}`
  if (url.length <= MAX_LINK_LENGTH) return { kind: 'link', url }
  return { kind: 'text', text: resultsAsText(people, assignments) }
}