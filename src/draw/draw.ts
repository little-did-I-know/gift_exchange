import { graphemeLength } from '../text/graphemes'
import type { Assignment, Setup } from './types'

export const MIN_PEOPLE = 3
export const MAX_PEOPLE = 30
export const MAX_NAME_LENGTH = 20

export type ValidationCode =
  | 'too-few'
  | 'too-many'
  | 'duplicate-name'
  | 'empty-name'
  | 'name-too-long'
  | 'unknown-person'
  | 'infeasible'

export type ValidationResult =
  | { ok: true }
  | { ok: false; code: ValidationCode; message: string; names?: string[] }

export type RandomSource = () => number

const secureRandom: RandomSource = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

function shuffled<T>(items: readonly T[], random: RandomSource): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

const nameLength = (name: string) => graphemeLength(name.trim())

/** For each giver id, the receiver ids they are allowed to draw. */
function allowedReceivers(setup: Setup): Map<string, string[]> {
  const blocked = new Set<string>()
  for (const [x, y] of setup.blocked) {
    blocked.add(`${x}|${y}`)
    blocked.add(`${y}|${x}`)
  }
  const result = new Map<string, string[]>()
  for (const giver of setup.people) {
    result.set(
      giver.id,
      setup.people.filter((r) => r.id !== giver.id && !blocked.has(`${giver.id}|${r.id}`)).map((r) => r.id),
    )
  }
  return result
}

/** Perfect matching of givers to receivers (Kuhn's algorithm), or null if none exists. */
function matchAll(givers: readonly string[], options: Map<string, string[]>): Map<string, string> | null {
  const receiverOwner = new Map<string, string>()

  const tryAssign = (giver: string, seen: Set<string>): boolean => {
    for (const receiver of options.get(giver) ?? []) {
      if (seen.has(receiver)) continue
      seen.add(receiver)
      const owner = receiverOwner.get(receiver)
      if (owner === undefined || tryAssign(owner, seen)) {
        receiverOwner.set(receiver, giver)
        return true
      }
    }
    return false
  }

  for (const giver of givers) {
    if (!tryAssign(giver, new Set())) return null
  }
  const byGiver = new Map<string, string>()
  for (const [receiver, giver] of receiverOwner) byGiver.set(giver, receiver)
  return byGiver
}

export function validateSetup(setup: Setup): ValidationResult {
  const { people, blocked } = setup
  if (people.length < MIN_PEOPLE) {
    return { ok: false, code: 'too-few', message: `Add at least ${MIN_PEOPLE} people.` }
  }
  if (people.length > MAX_PEOPLE) {
    return { ok: false, code: 'too-many', message: `A draw can have at most ${MAX_PEOPLE} people.` }
  }
  for (const person of people) {
    if (person.name.trim() === '') {
      return { ok: false, code: 'empty-name', message: 'Every person needs a name.' }
    }
    if (nameLength(person.name) > MAX_NAME_LENGTH) {
      return {
        ok: false,
        code: 'name-too-long',
        message: `"${person.name.trim()}" is longer than ${MAX_NAME_LENGTH} characters.`,
        names: [person.name.trim()],
      }
    }
  }
  const seen = new Set<string>()
  for (const person of people) {
    const key = person.name.trim().toLowerCase()
    if (seen.has(key)) {
      return {
        ok: false,
        code: 'duplicate-name',
        message: `"${person.name.trim()}" appears more than once.`,
        names: [person.name.trim()],
      }
    }
    seen.add(key)
  }
  const ids = new Set(people.map((p) => p.id))
  for (const [x, y] of blocked) {
    if (!ids.has(x) || !ids.has(y)) {
      return { ok: false, code: 'unknown-person', message: 'A rule mentions someone who is not in the list.' }
    }
  }

  const options = allowedReceivers(setup)
  const nameOf = new Map(people.map((p) => [p.id, p.name.trim()]))
  if (matchAll(people.map((p) => p.id), options)) return { ok: true }

  const stuck = people.filter((p) => (options.get(p.id) ?? []).length === 0).map((p) => p.name.trim())
  if (stuck.length > 0) {
    return {
      ok: false,
      code: 'infeasible',
      message: `${stuck.join(', ')} can't be matched with anyone because of the rules. Remove some rules.`,
      names: stuck,
    }
  }
  const involved = [...new Set(blocked.flatMap(([x, y]) => [nameOf.get(x) ?? x, nameOf.get(y) ?? y]))]
  const pairs = blocked.map(([x, y]) => `${nameOf.get(x)} & ${nameOf.get(y)}`).join(', ')
  return {
    ok: false,
    code: 'infeasible',
    message: `These rules make a draw impossible: ${pairs}. Remove one or more of them.`,
    names: involved,
  }
}

/** How many random arrangements to try before falling back to the exact matcher. */
const MAX_UNIFORM_TRIES = 5000

/**
 * Picks a uniformly random valid arrangement by shuffling and keeping the first valid one.
 * Returns null when valid arrangements are so rare that this gives up.
 */
function sampleUniform(
  ids: readonly string[],
  options: Map<string, string[]>,
  random: RandomSource,
): Map<string, string> | null {
  const allowed = new Map([...options].map(([giver, receivers]) => [giver, new Set(receivers)]))
  for (let attempt = 0; attempt < MAX_UNIFORM_TRIES; attempt++) {
    const receivers = shuffled(ids, random)
    if (ids.every((giver, i) => allowed.get(giver)?.has(receivers[i]))) {
      return new Map(ids.map((giver, i) => [giver, receivers[i]]))
    }
  }
  return null
}

/** Computes the draw. Throws if the setup is invalid. The result is in reveal order. */
export function computeDraw(setup: Setup, random: RandomSource = secureRandom): Assignment[] {
  const validation = validateSetup(setup)
  if (!validation.ok) throw new Error(validation.message)

  const options = allowedReceivers(setup)
  const ids = setup.people.map((p) => p.id)

  let matching = sampleUniform(ids, options, random)
  if (!matching) {
    // Very strict rules: fall back to an exact (not perfectly uniform) matching.
    const shuffledOptions = new Map<string, string[]>()
    for (const [giver, receivers] of options) shuffledOptions.set(giver, shuffled(receivers, random))
    matching = matchAll(shuffled(ids, random), shuffledOptions)
  }
  if (!matching) throw new Error('No valid draw exists.')

  const chosen = matching
  return shuffled(ids, random).map((giverId) => ({ giverId, receiverId: chosen.get(giverId) as string }))
}