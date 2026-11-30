import type { Transport, WireMessage } from './transport'

class MemoryNode implements Transport {
  private readonly peers = new Map<string, MemoryNode>()
  private readonly messageCbs: ((from: string, msg: WireMessage) => void)[] = []
  private readonly joinCbs: ((peerId: string) => void)[] = []
  private readonly leaveCbs: ((peerId: string) => void)[] = []

  constructor(
    readonly selfId: string,
    private readonly onClosed: () => void,
  ) {}

  private deliver(from: string, msg: WireMessage) {
    this.messageCbs.forEach((cb) => cb(from, msg))
  }

  sendTo(peerId: string, msg: WireMessage) {
    this.peers.get(peerId)?.deliver(this.selfId, msg)
  }

  broadcast(msg: WireMessage) {
    for (const peer of [...this.peers.values()]) peer.deliver(this.selfId, msg)
  }

  onMessage(cb: (from: string, msg: WireMessage) => void) { this.messageCbs.push(cb) }
  onPeerJoin(cb: (peerId: string) => void) { this.joinCbs.push(cb) }
  onPeerLeave(cb: (peerId: string) => void) { this.leaveCbs.push(cb) }

  link(other: MemoryNode) {
    this.peers.set(other.selfId, other)
    other.peers.set(this.selfId, this)
    this.joinCbs.forEach((cb) => cb(other.selfId))
    other.joinCbs.forEach((cb) => cb(this.selfId))
  }

  kick(peerId: string) {
    const other = this.peers.get(peerId)
    if (!other) return
    this.peers.delete(peerId)
    other.peers.delete(this.selfId)
    other.leaveCbs.forEach((cb) => cb(this.selfId))
    this.leaveCbs.forEach((cb) => cb(peerId))
  }

  close() {
    for (const id of [...this.peers.keys()]) this.kick(id)
    this.onClosed()
  }
}

/** An in-process network that behaves like a broker with registered host ids. Used in tests. */
export function createMemoryNetwork() {
  const hosts = new Map<string, MemoryNode>()
  let viewerCount = 0
  return {
    createHost(hostId: string): Transport {
      if (hosts.has(hostId)) throw new Error(`Host id "${hostId}" is already taken`)
      const node = new MemoryNode(hostId, () => hosts.delete(hostId))
      hosts.set(hostId, node)
      return node
    },
    async connect(hostId: string): Promise<Transport> {
      const host = hosts.get(hostId)
      if (!host) throw new Error('Host not found')
      const viewer = new MemoryNode(`viewer-${++viewerCount}`, () => {})
      host.link(viewer)
      return viewer
    },
  }
}
