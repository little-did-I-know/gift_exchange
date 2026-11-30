import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import type { Transport, WireMessage } from './transport'
import { parseWireMessage } from './wire'

const OPEN_TIMEOUT_MS = 12000
const ID_RETRIES = 5
const ID_RETRY_MS = 1500

class PeerNode implements Transport {
  private readonly connections = new Map<string, DataConnection>()
  private readonly messageCbs: ((from: string, msg: WireMessage) => void)[] = []
  private readonly joinCbs: ((peerId: string) => void)[] = []
  private readonly leaveCbs: ((peerId: string) => void)[] = []

  constructor(
    private readonly peer: Peer,
    readonly selfId: string,
  ) {}

  /** Wires up a data connection once it is open. */
  adopt(conn: DataConnection) {
    this.connections.set(conn.peer, conn)
    conn.on('data', (data) => {
      const msg = parseWireMessage(data)
      if (msg) this.messageCbs.forEach((cb) => cb(conn.peer, msg))
    })
    const gone = () => {
      if (this.connections.get(conn.peer) !== conn) return
      this.connections.delete(conn.peer)
      this.leaveCbs.forEach((cb) => cb(conn.peer))
    }
    conn.on('close', gone)
    conn.on('error', gone)
    this.joinCbs.forEach((cb) => cb(conn.peer))
  }

  sendTo(peerId: string, msg: WireMessage) {
    const conn = this.connections.get(peerId)
    if (conn?.open) conn.send(msg)
  }

  broadcast(msg: WireMessage) {
    for (const conn of this.connections.values()) if (conn.open) conn.send(msg)
  }

  onMessage(cb: (from: string, msg: WireMessage) => void) { this.messageCbs.push(cb) }
  onPeerJoin(cb: (peerId: string) => void) { this.joinCbs.push(cb) }
  onPeerLeave(cb: (peerId: string) => void) { this.leaveCbs.push(cb) }

  kick(peerId: string) {
    this.connections.get(peerId)?.close()
  }

  close() {
    this.peer.destroy()
  }

  /** The peer's own signalling connection dropped; lets the app surface it. */
  onPeerError(cb: (error: Error) => void) {
    this.peer.on('error', cb)
  }
}

function randomHostId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  return 'gift-' + [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('')
}

function openPeer(id: string | undefined): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id) : new Peer()
    const timer = setTimeout(() => {
      peer.destroy()
      reject(new Error('Could not reach the connection service.'))
    }, OPEN_TIMEOUT_MS)
    peer.on('open', () => {
      clearTimeout(timer)
      resolve(peer)
    })
    peer.on('error', (error) => {
      clearTimeout(timer)
      peer.destroy()
      reject(error)
    })
  })
}

/** Registers the host under a saved id (so the viewer link survives a refresh) or a fresh one. */
export async function createPeerTransportHost(savedId: string | null): Promise<Transport> {
  const id = savedId ?? randomHostId()
  let lastError: unknown
  for (let attempt = 0; attempt < ID_RETRIES; attempt++) {
    try {
      const peer = await openPeer(id)
      const node = new PeerNode(peer, id)
      peer.on('connection', (conn) => conn.on('open', () => node.adopt(conn)))
      return node
    } catch (error) {
      lastError = error
      // The broker may still hold the old registration for a few seconds after a refresh.
      await new Promise((r) => setTimeout(r, ID_RETRY_MS))
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Could not start hosting.')
}

/** Connects a viewer to the host's id. */
export async function createPeerTransportViewer(hostId: string): Promise<Transport> {
  const peer = await openPeer(undefined)
  return new Promise<Transport>((resolve, reject) => {
    const node = new PeerNode(peer, peer.id)
    const conn = peer.connect(hostId, { reliable: true })
    const timer = setTimeout(() => {
      peer.destroy()
      reject(new Error('Could not connect to the host.'))
    }, OPEN_TIMEOUT_MS)
    conn.on('open', () => {
      clearTimeout(timer)
      node.adopt(conn)
      resolve(node)
    })
    const fail = (error: unknown) => {
      clearTimeout(timer)
      peer.destroy()
      reject(error instanceof Error ? error : new Error('Could not connect to the host.'))
    }
    conn.on('error', fail)
    peer.on('error', fail)
  })
}
