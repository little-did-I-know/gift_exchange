export interface Person {
  readonly id: string
  readonly name: string
}

/** Pairs of person ids who must never draw each other, in either direction. */
export type BlockedPair = readonly [string, string]

export interface Setup {
  readonly people: readonly Person[]
  readonly blocked: readonly BlockedPair[]
}

export interface Assignment {
  readonly giverId: string
  readonly receiverId: string
}
