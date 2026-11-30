import type { Timers, Transport } from '../net/transport'

/** Everything the live flows need from the outside world, so tests can swap in fakes. */
export interface FlowDeps {
  createHostTransport(savedId: string | null): Promise<Transport>
  connectToHost(hostId: string): Promise<Transport>
  timers: Timers
  store: Storage
  /** The page address without the # part, used to build links. */
  baseUrl: string
}