import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { Assignment, Person } from '../draw/types'

export const MAX_LINK_LENGTH = 2000

export interface DecodedResults {
  people: Person[]
  assignments: Assignment[]
}

export type ResultsLink = { kind: 'link'; url: string } | { kind: 'text'; text: string }

type Payload = [string[], [number, number][]]

/** Compresses names and pairings into a string that is safe inside a URL fragment. */
export function encodeResults(people: readonly Person[], assignments: readonly Assignment[]): string {
  const indexOf = new Map(people.map((p, i) => [p.id, i]))
  const pairs: [number, number][] = assignments.map((a) => [
    indexOf.get(a.giverId) ?? -1,
    indexOf.get(a.receiverId) ?? -1,
  ])
  const payload: Payload = [people.map((p) => p.name), pairs]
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
    if (!Array.isArray(data) || data.length !== 2) return null
    const [names, pairs] = data as [unknown, unknown]
    if (!Array.isArray(names) || !names.every((n) => typeof n === 'string')) return null
    if (!Array.isArray(pairs)) return null
    const people = (names as string[]).map((name, i) => ({ id: `p${i}`, name }))
    const assignments: Assignment[] = []
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2) return null
      const [giver, receiver] = pair as [unknown, unknown]
      if (!isIndex(giver, people.length) || !isIndex(receiver, people.length)) return null
      assignments.push({ giverId: `p${giver}`, receiverId: `p${receiver}` })
    }
    return { people, assignments }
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
): ResultsLink {
  const url = `${baseUrl}#/results/${encodeResults(people, assignments)}`
  if (url.length <= MAX_LINK_LENGTH) return { kind: 'link', url }
  return { kind: 'text', text: resultsAsText(people, assignments) }
}
