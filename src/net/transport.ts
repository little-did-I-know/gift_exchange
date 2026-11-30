import type { SessionState } from '../session/state'

export type WireMessage =
  | { t: 'hello'; name: string }
  /** offsetMs is how far into the current step the host was when it sent this (host-measured, so clocks need not agree). */
  | { t: 'state'; state: SessionState; offsetMs: number }
  | { t: 'bye' }

/** A node in the host-and-viewers network. A viewer only ever has the host as a peer. */
export interface Transport {
  readonly selfId: string
  sendTo(peerId: string, msg: WireMessage): void
  /** Host: every connected viewer. Viewer: the host. */
  broadcast(msg: WireMessage): void
  onMessage(cb: (from: string, msg: WireMessage) => void): void
  onPeerJoin(cb: (peerId: string) => void): void
  onPeerLeave(cb: (peerId: string) => void): void
  /** Disconnects one peer. */
  kick(peerId: string): void
  close(): void
}

export interface Timers {
  now: () => number
  setTimer: (fn: () => void, ms: number) => unknown
  clearTimer: (handle: unknown) => void
}
