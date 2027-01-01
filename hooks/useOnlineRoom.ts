'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { DataConnection, Peer, PeerOptions } from 'peerjs'

import { EMOTE_KEYS } from '@/lib/battleship/emotes'
import {
  FLEET,
  applyShot,
  coordKey,
  getShipCells,
  getSunkShips,
  isInsideBoard,
  shotsForTurn,
  sunkShipFromCells,
  toSunkShip,
  type Coord,
  type Orientation,
  type PlacedShip,
  type ShipId,
  type ShotMap,
  type ShotOutcome,
  type SunkShip,
} from '@/lib/battleship/rules'
import { soundEngine } from '@/lib/battleship/sound'

export type OnlineRole = 'host' | 'client'
export type OnlineConnection =
  | 'idle'
  | 'hosting'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'closed'
  | 'error'
export type OnlineStage = 'lobby' | 'setup' | 'battle' | 'gameover'
export type OnlineTurn = 'me' | 'opponent'

export interface OnlineEmote {
  key: string
  from: 'me' | 'opponent'
  id: number
}

export interface OnlineState {
  role: OnlineRole | null
  connection: OnlineConnection
  stage: OnlineStage
  code: string | null
  error: string | null
  salvo: boolean
  myName: string
  opponentName: string | null
  myFleet: PlacedShip[]
  myReady: boolean
  opponentReady: boolean
  turn: OnlineTurn
  shotsLeft: number
  /** Shots the opponent fired at my fleet, resolved by me. */
  incomingShots: ShotMap
  /** Shots I fired at the opponent's fleet, with the results they returned. */
  outgoingShots: ShotMap
  pendingShot: Coord | null
  /** Opponent ships I have sunk (cells are revealed on sink). */
  enemySunk: SunkShip[]
  /** Opponent's full fleet, revealed only when the game ends. */
  enemyFleetRevealed: PlacedShip[] | null
  winner: OnlineTurn | null
  rematchMine: boolean
  rematchTheirs: boolean
  emote: OnlineEmote | null
}

interface HelloMessage {
  t: 'hello'
  name: string
  resume: boolean
}

interface WelcomeMessage {
  t: 'welcome'
  name: string
  salvo: boolean
}

interface BusyMessage {
  t: 'busy'
}

interface ResyncSnapshot {
  hostName: string
  clientName: string
  salvo: boolean
  stage: 'setup' | 'battle' | 'gameover'
  turn: 'host' | 'client'
  shotsLeft: number
  hostReady: boolean
  clientReady: boolean
  /** Host's shots at the client's fleet (the client's incoming fire). */
  hostOutgoing: ShotMap
  /** Client's shots at the host's fleet (the client's outgoing fire). */
  clientOutgoing: ShotMap
  hostEnemySunk: SunkShip[]
  clientEnemySunk: SunkShip[]
  winner: 'host' | 'client' | null
  hostFleetForClient: PlacedShip[] | null
  clientFleetForHost: PlacedShip[] | null
}

interface ResyncMessage {
  t: 'resync'
  snapshot: ResyncSnapshot
}

interface ReadyMessage {
  t: 'ready'
}

interface ShotMessage {
  t: 'shot'
  coord: Coord
}

interface ResultMessage {
  t: 'result'
  coord: Coord
  outcome: ShotOutcome
  shipId?: ShipId
  sunkCells?: Coord[]
  gameOver: boolean
  fleet?: PlacedShip[]
}

interface TurnEndMessage {
  t: 'turn-end'
}

interface EmoteMessage {
  t: 'emote'
  key: string
}

interface RematchMessage {
  t: 'rematch'
}

interface PingMessage {
  t: 'ping'
}

interface PongMessage {
  t: 'pong'
}

type WireMessage =
  | HelloMessage
  | WelcomeMessage
  | BusyMessage
  | ResyncMessage
  | ReadyMessage
  | ShotMessage
  | ResultMessage
  | TurnEndMessage
  | EmoteMessage
  | RematchMessage
  | PingMessage
  | PongMessage

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const ROOM_CODE_LENGTH = 6
const MAX_RECONNECT_ATTEMPTS = 20
const HOST_GRACE_MS = 60000
const JOIN_TIMEOUT_MS = 14000
const INITIAL_JOIN_GRACE_MS = 4000
/** Heartbeat cadence; a silent peer is declared lost a few seconds after this. */
const HEARTBEAT_MS = 2500
const WATCHDOG_MS = 1500
const HOST_STALE_MS = 6500
const CLIENT_STALE_MS = 10000

type PeerCtor = typeof Peer
type PeerModule = typeof import('peerjs')

const PEER_OPTIONS: PeerOptions = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
    ],
  },
}

let peerModulePromise: Promise<PeerModule | null> | null = null

function loadPeerModule(): Promise<PeerModule | null> {
  if (!peerModulePromise) {
    peerModulePromise = import('peerjs').catch(() => null)
  }
  return peerModulePromise
}

interface NetState {
  peer: Peer | null
  conn: DataConnection | null
  role: OnlineRole | null
  code: string | null
  graceTimer: number | null
  joinTimer: number | null
  reconnectTimer: number | null
  reconnectAttempts: number
  idRetries: number
  everConnected: boolean
  /** Timestamp of the last message received from the opponent. */
  lastSeen: number
}

function createNetState(): NetState {
  return {
    peer: null,
    conn: null,
    role: null,
    code: null,
    graceTimer: null,
    joinTimer: null,
    reconnectTimer: null,
    reconnectAttempts: 0,
    idRetries: 0,
    everConnected: false,
    lastSeen: 0,
  }
}

export function createInitialOnlineState(): OnlineState {
  return {
    role: null,
    connection: 'idle',
    stage: 'lobby',
    code: null,
    error: null,
    salvo: false,
    myName: '',
    opponentName: null,
    myFleet: [],
    myReady: false,
    opponentReady: false,
    turn: 'opponent',
    shotsLeft: 0,
    incomingShots: {},
    outgoingShots: {},
    pendingShot: null,
    enemySunk: [],
    enemyFleetRevealed: null,
    winner: null,
    rematchMine: false,
    rematchTheirs: false,
    emote: null,
  }
}

/* ------------------------------------------------------------------ */
/* Room codes                                                          */
/* ------------------------------------------------------------------ */

export function generateRoomCode(): string {
  const values = new Uint32Array(ROOM_CODE_LENGTH)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(values)
  } else {
    for (let i = 0; i < values.length; i += 1) values[i] = Math.floor(Math.random() * 0xffffffff)
  }
  let code = ''
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    code += ROOM_CODE_ALPHABET[values[i] % ROOM_CODE_ALPHABET.length]
  }
  return code
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .split('')
    .filter((char) => ROOM_CODE_ALPHABET.includes(char))
    .slice(0, ROOM_CODE_LENGTH)
    .join('')
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code)
}

function peerIdFor(code: string): string {
  return `sonarstrike-v1-${code}`
}

/* ------------------------------------------------------------------ */
/* Wire validation                                                     */
/* ------------------------------------------------------------------ */

export function cleanPlayerName(input: unknown): string {
  if (typeof input !== 'string') return 'Commander'
  const cleaned = input
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18)
  return cleaned.length > 0 ? cleaned : 'Commander'
}

function parseCoord(raw: unknown): Coord | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as { col?: unknown; row?: unknown }
  if (typeof value.col !== 'number' || typeof value.row !== 'number') return null
  if (!Number.isInteger(value.col) || !Number.isInteger(value.row)) return null
  const coord = { col: value.col, row: value.row }
  return isInsideBoard(coord) ? coord : null
}

function isShipId(value: unknown): value is ShipId {
  return typeof value === 'string' && FLEET.some((ship) => ship.id === value)
}

function parseShotMap(raw: unknown): ShotMap {
  const result: ShotMap = {}
  if (!raw || typeof raw !== 'object') return result
  let count = 0
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 100) break
    const match = /^([0-9]),([0-9])$/.exec(key)
    if (!match) continue
    if (value !== 'miss' && value !== 'hit' && value !== 'sunk') continue
    result[key] = value
    count += 1
  }
  return result
}

function parseFleet(raw: unknown): PlacedShip[] | null {
  if (raw == null) return null
  if (!Array.isArray(raw) || raw.length > FLEET.length) return null
  const fleet: PlacedShip[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null
    const candidate = item as Record<string, unknown>
    if (!isShipId(candidate.id)) return null
    const spec = FLEET.find((ship) => ship.id === candidate.id)
    if (!spec) return null
    if (fleet.some((ship) => ship.id === spec.id)) return null
    if (candidate.orientation !== 'horizontal' && candidate.orientation !== 'vertical') return null
    if (typeof candidate.col !== 'number' || typeof candidate.row !== 'number') return null
    if (!Number.isInteger(candidate.col) || !Number.isInteger(candidate.row)) return null
    const placed: PlacedShip = {
      id: spec.id,
      name: spec.name,
      length: spec.length,
      col: candidate.col,
      row: candidate.row,
      orientation: candidate.orientation as Orientation,
    }
    if (!getShipCells(placed).every(isInsideBoard)) return null
    fleet.push(placed)
  }
  return fleet
}

function parseSunkShips(raw: unknown): SunkShip[] {
  if (!Array.isArray(raw)) return []
  const sunk: SunkShip[] = []
  for (const item of raw.slice(0, FLEET.length)) {
    if (!item || typeof item !== 'object') continue
    const candidate = item as Record<string, unknown>
    if (!isShipId(candidate.id)) continue
    if (!Array.isArray(candidate.cells)) continue
    const cells = candidate.cells
      .map(parseCoord)
      .filter((cell): cell is Coord => cell !== null)
      .slice(0, 5)
    if (cells.length < 2) continue
    if (sunk.some((ship) => ship.id === candidate.id)) continue
    sunk.push(sunkShipFromCells(candidate.id, cells))
  }
  return sunk
}

function parseSnapshot(raw: unknown): ResyncSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const stage = data.stage
  if (stage !== 'setup' && stage !== 'battle' && stage !== 'gameover') return null
  const turn = data.turn === 'host' || data.turn === 'client' ? data.turn : null
  if (!turn) return null
  const winnerRaw = data.winner
  const winner = winnerRaw === 'host' || winnerRaw === 'client' ? winnerRaw : null
  const shotsLeft = typeof data.shotsLeft === 'number' && Number.isFinite(data.shotsLeft)
    ? Math.min(5, Math.max(0, Math.floor(data.shotsLeft)))
    : 0

  return {
    hostName: cleanPlayerName(data.hostName),
    clientName: cleanPlayerName(data.clientName),
    salvo: data.salvo === true,
    stage,
    turn,
    shotsLeft,
    hostReady: data.hostReady === true,
    clientReady: data.clientReady === true,
    hostOutgoing: parseShotMap(data.hostOutgoing),
    clientOutgoing: parseShotMap(data.clientOutgoing),
    hostEnemySunk: parseSunkShips(data.hostEnemySunk),
    clientEnemySunk: parseSunkShips(data.clientEnemySunk),
    winner,
    hostFleetForClient: parseFleet(data.hostFleetForClient),
    clientFleetForHost: parseFleet(data.clientFleetForHost),
  }
}

function parseMessage(raw: unknown): WireMessage | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>

  switch (data.t) {
    case 'hello':
      return { t: 'hello', name: cleanPlayerName(data.name), resume: data.resume === true }
    case 'welcome':
      return { t: 'welcome', name: cleanPlayerName(data.name), salvo: data.salvo === true }
    case 'busy':
      return { t: 'busy' }
    case 'ready':
      return { t: 'ready' }
    case 'shot': {
      const coord = parseCoord(data.coord)
      return coord ? { t: 'shot', coord } : null
    }
    case 'result': {
      const coord = parseCoord(data.coord)
      const outcome = data.outcome
      if (!coord || (outcome !== 'miss' && outcome !== 'hit' && outcome !== 'sunk')) return null
      const sunkCells = Array.isArray(data.sunkCells)
        ? data.sunkCells
            .map(parseCoord)
            .filter((cell): cell is Coord => cell !== null)
            .slice(0, 5)
        : undefined
      return {
        t: 'result',
        coord,
        outcome,
        shipId: isShipId(data.shipId) ? data.shipId : undefined,
        sunkCells: sunkCells && sunkCells.length > 0 ? sunkCells : undefined,
        gameOver: data.gameOver === true,
        fleet: parseFleet(data.fleet) ?? undefined,
      }
    }
    case 'turn-end':
      return { t: 'turn-end' }
    case 'emote':
      return typeof data.key === 'string' && EMOTE_KEYS.has(data.key)
        ? { t: 'emote', key: data.key }
        : null
    case 'rematch':
      return { t: 'rematch' }
    case 'ping':
      return { t: 'ping' }
    case 'pong':
      return { t: 'pong' }
    case 'resync': {
      const snapshot = parseSnapshot(data.snapshot)
      return snapshot ? { t: 'resync', snapshot } : null
    }
    default:
      return null
  }
}

/* ------------------------------------------------------------------ */
/* Pure state transitions                                              */
/* ------------------------------------------------------------------ */

function beginBattleState(state: OnlineState, myTurn: boolean): OnlineState {
  return {
    ...state,
    stage: 'battle',
    turn: myTurn ? 'me' : 'opponent',
    shotsLeft: myTurn ? shotsForTurn(state.myFleet, state.incomingShots, state.salvo) : 0,
    pendingShot: null,
    winner: null,
  }
}

function resetForRematch(state: OnlineState): OnlineState {
  return {
    ...state,
    stage: 'setup',
    myFleet: [],
    myReady: false,
    opponentReady: false,
    turn: 'opponent',
    shotsLeft: 0,
    incomingShots: {},
    outgoingShots: {},
    pendingShot: null,
    enemySunk: [],
    enemyFleetRevealed: null,
    winner: null,
    rematchMine: false,
    rematchTheirs: false,
  }
}

function applySnapshot(state: OnlineState, snapshot: ResyncSnapshot): OnlineState {
  const myTurn = snapshot.turn === 'client'
  // The host only tracks its own remaining shots, so mine are rebuilt from my fleet:
  // if I was mid-turn I keep my local count, otherwise my turn starts fresh.
  const wasMidTurn = myTurn && state.turn === 'me' && state.shotsLeft > 0
  const shotsLeft = myTurn
    ? wasMidTurn
      ? state.shotsLeft
      : shotsForTurn(state.myFleet, snapshot.hostOutgoing, snapshot.salvo)
    : 0

  return {
    ...state,
    connection: 'connected',
    stage: snapshot.stage,
    salvo: snapshot.salvo,
    opponentName: snapshot.hostName || state.opponentName,
    myReady: snapshot.clientReady,
    opponentReady: snapshot.hostReady,
    turn: myTurn ? 'me' : 'opponent',
    shotsLeft,
    incomingShots: snapshot.hostOutgoing,
    outgoingShots: snapshot.clientOutgoing,
    pendingShot: null,
    enemySunk: snapshot.clientEnemySunk,
    enemyFleetRevealed: snapshot.hostFleetForClient,
    winner: snapshot.winner === 'host' ? 'opponent' : snapshot.winner === 'client' ? 'me' : null,
    rematchMine: false,
    rematchTheirs: false,
  }
}

function playImpactSound(outcome: ShotOutcome) {
  if (outcome === 'miss') {
    soundEngine.play('splash')
  } else if (outcome === 'hit') {
    soundEngine.play('explosion')
  } else {
    soundEngine.play('explosion')
    window.setTimeout(() => soundEngine.play('sink'), 190)
  }
}

/* ------------------------------------------------------------------ */
/* Hook                                                                */
/* ------------------------------------------------------------------ */

export function useOnlineRoom() {
  const [state, setState] = useState<OnlineState>(createInitialOnlineState)
  const stateRef = useRef(state)
  const netRef = useRef<NetState>(createNetState())
  const sessionRef = useRef(0)
  const peerModuleRef = useRef<PeerModule | null>(null)

  const update = useCallback((updater: (current: OnlineState) => OnlineState) => {
    const current = stateRef.current
    const next = updater(current)
    if (next === current) return
    stateRef.current = next
    setState(next)
  }, [])

  const send = useCallback((message: WireMessage): boolean => {
    const conn = netRef.current.conn
    if (!conn || !conn.open) return false
    try {
      conn.send(message)
      return true
    } catch {
      return false
    }
  }, [])

  const clearTimer = (key: 'graceTimer' | 'joinTimer' | 'reconnectTimer') => {
    const net = netRef.current
    if (net[key] !== null) {
      window.clearTimeout(net[key] as number)
      net[key] = null
    }
  }

  const cleanupNet = useCallback(() => {
    const net = netRef.current
    if (net.graceTimer !== null) window.clearTimeout(net.graceTimer)
    if (net.joinTimer !== null) window.clearTimeout(net.joinTimer)
    if (net.reconnectTimer !== null) window.clearTimeout(net.reconnectTimer)
    net.graceTimer = null
    net.joinTimer = null
    net.reconnectTimer = null

    const conn = net.conn
    net.conn = null
    if (conn) {
      try {
        conn.removeAllListeners()
        conn.close()
      } catch {
        // Already closed.
      }
    }

    const peer = net.peer
    net.peer = null
    if (peer) {
      try {
        peer.removeAllListeners()
        peer.destroy()
      } catch {
        // Already destroyed.
      }
    }
  }, [])

  const teardown = useCallback(() => {
    sessionRef.current += 1
    cleanupNet()
    const net = netRef.current
    net.role = null
    net.code = null
    net.everConnected = false
    net.reconnectAttempts = 0
    net.idRetries = 0
  }, [cleanupNet])

  /* ---------- Host helpers ---------- */

  const buildSnapshot = (): ResyncMessage => {
    const s = stateRef.current
    return {
      t: 'resync',
      snapshot: {
        hostName: s.myName,
        clientName: s.opponentName ?? 'Challenger',
        salvo: s.salvo,
        stage: s.stage === 'lobby' ? 'setup' : s.stage,
        turn: s.turn === 'me' ? 'host' : 'client',
        shotsLeft: s.shotsLeft,
        hostReady: s.myReady,
        clientReady: s.opponentReady,
        hostOutgoing: s.outgoingShots,
        clientOutgoing: s.incomingShots,
        hostEnemySunk: s.enemySunk,
        clientEnemySunk: getSunkShips(s.myFleet, s.incomingShots).map(toSunkShip),
        winner: s.winner === 'me' ? 'host' : s.winner === 'opponent' ? 'client' : null,
        hostFleetForClient: s.winner === 'opponent' ? s.myFleet : null,
        clientFleetForHost: s.enemyFleetRevealed,
      },
    }
  }

  const rejectConnection = (conn: DataConnection) => {
    const notify = () => {
      try {
        conn.send({ t: 'busy' } satisfies BusyMessage)
      } catch {
        // Ignore: the connection is already gone.
      }
      window.setTimeout(() => {
        try {
          conn.close()
        } catch {
          // Ignore.
        }
      }, 250)
    }
    if (conn.open) notify()
    else conn.on('open', notify)
    window.setTimeout(() => {
      try {
        if (!conn.open) conn.close()
      } catch {
        // Ignore.
      }
    }, 4000)
  }

  /* ---------- Connection lifecycle ---------- */

  const enterHostReconnect = () => {
    update((cur) => ({ ...cur, connection: 'reconnecting', pendingShot: null }))
    clearTimer('graceTimer')
    netRef.current.graceTimer = window.setTimeout(() => {
      netRef.current.graceTimer = null
      const latest = stateRef.current
      if (latest.connection !== 'reconnecting') return
      update(() => ({
        ...createInitialOnlineState(),
        role: 'host',
        connection: 'waiting',
        stage: 'lobby',
        code: latest.code,
        salvo: latest.salvo,
        myName: latest.myName,
      }))
    }, HOST_GRACE_MS)
  }

  const handleConnectionClosed = (conn: DataConnection) => {
    const net = netRef.current
    if (net.conn !== conn) return
    net.conn = null

    const s = stateRef.current
    if (s.role === null) return
    if (s.connection === 'idle' || s.connection === 'closed' || s.connection === 'error') return

    if (s.role === 'host') {
      if (s.stage === 'lobby' || s.connection === 'hosting' || s.connection === 'waiting') {
        update((cur) => ({
          ...cur,
          connection: 'waiting',
          opponentName: null,
          opponentReady: false,
          myReady: false,
        }))
        return
      }
      if (s.connection === 'reconnecting') return
      enterHostReconnect()
      return
    }

    // Client
    if (s.connection === 'reconnecting') return
    if (s.stage === 'setup' || s.stage === 'battle' || s.stage === 'gameover') {
      update((cur) => ({ ...cur, connection: 'reconnecting', pendingShot: null }))
      startClientReconnect()
    } else {
      update((cur) => ({
        ...cur,
        connection: 'closed',
        error: 'The connection to the room closed.',
      }))
    }
  }

  /**
   * A silently dead data channel never fires "close", so the heartbeat watchdog calls this
   * to abandon it and fall into the same reconnect path as a clean drop.
   */
  const handleStaleConnection = () => {
    const net = netRef.current
    const s = stateRef.current
    if (s.connection !== 'connected' || s.role === null) return

    const conn = net.conn
    net.conn = null
    if (conn) {
      try {
        conn.removeAllListeners()
        conn.close()
      } catch {
        // Ignore.
      }
    }

    if (s.role === 'host') {
      enterHostReconnect()
    } else {
      update((cur) => ({ ...cur, connection: 'reconnecting', pendingShot: null }))
      startClientReconnect()
    }
  }

  const attachConnection = (conn: DataConnection) => {
    const net = netRef.current
    const previous = net.conn
    if (previous && previous !== conn) {
      try {
        previous.removeAllListeners()
        previous.close()
      } catch {
        // Ignore.
      }
    }
    net.conn = conn
    net.lastSeen = Date.now()

    conn.on('data', (data) => {
      if (netRef.current.conn !== conn) return
      netRef.current.lastSeen = Date.now()
      handleMessage(data, conn)
    })
    conn.on('close', () => handleConnectionClosed(conn))
    conn.on('error', () => handleConnectionClosed(conn))
  }

  const startClientReconnect = () => {
    const net = netRef.current
    if (net.reconnectTimer !== null) {
      window.clearTimeout(net.reconnectTimer)
      net.reconnectTimer = null
    }
    net.reconnectAttempts = 0

    const attempt = () => {
      const s = stateRef.current
      if (s.connection !== 'reconnecting' || s.role !== 'client') return
      const currentNet = netRef.current
      const peer = currentNet.peer
      if (!peer || peer.destroyed || !s.code) {
        update((cur) => ({
          ...cur,
          connection: 'closed',
          error: 'Connection to the room was lost.',
        }))
        return
      }

      currentNet.reconnectAttempts += 1
      if (currentNet.reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
        update((cur) => ({
          ...cur,
          connection: 'closed',
          error: 'Could not reconnect to the room. Your opponent may have left.',
        }))
        return
      }

      if (peer.disconnected) {
        try {
          peer.reconnect()
        } catch {
          // PeerJS will retry on its own.
        }
      }

      let conn: DataConnection
      try {
        conn = peer.connect(peerIdFor(s.code), { reliable: true })
      } catch {
        currentNet.reconnectTimer = window.setTimeout(attempt, 3000)
        return
      }

      attachConnection(conn)
      conn.on('open', () => {
        if (netRef.current.conn !== conn) return
        const activeNet = netRef.current
        if (activeNet.reconnectTimer !== null) {
          window.clearTimeout(activeNet.reconnectTimer)
          activeNet.reconnectTimer = null
        }
        send({ t: 'hello', name: stateRef.current.myName, resume: true })
        // If the host does not answer with a snapshot, try again.
        activeNet.reconnectTimer = window.setTimeout(attempt, INITIAL_JOIN_GRACE_MS)
      })

      currentNet.reconnectTimer = window.setTimeout(attempt, 3000)
    }

    attempt()
  }

  /* ---------- Incoming messages ---------- */

  const handleMessage = (raw: unknown, conn: DataConnection) => {
    const msg = parseMessage(raw)
    if (!msg) return
    const current = stateRef.current

    switch (msg.t) {
      case 'hello': {
        if (current.role !== 'host') return
        const resuming =
          msg.resume && current.opponentName !== null && current.stage !== 'lobby'

        if (resuming) {
          clearTimer('graceTimer')
          update((cur) => ({
            ...cur,
            connection: 'connected',
            opponentName: cur.opponentName ?? msg.name,
          }))
          send(buildSnapshot())
          return
        }

        if (current.stage !== 'lobby') {
          rejectConnection(conn)
          return
        }

        update((cur) => ({
          ...cur,
          connection: 'connected',
          stage: 'setup',
          opponentName: msg.name,
          opponentReady: false,
          myReady: false,
        }))
        send({ t: 'welcome', name: stateRef.current.myName, salvo: stateRef.current.salvo })
        return
      }

      case 'welcome': {
        if (current.role !== 'client') return
        clearTimer('joinTimer')
        netRef.current.everConnected = true
        update((cur) => ({
          ...cur,
          connection: 'connected',
          stage: 'setup',
          opponentName: msg.name,
          salvo: msg.salvo,
          myReady: false,
          opponentReady: false,
        }))
        return
      }

      case 'resync': {
        if (current.role !== 'client') return
        clearTimer('joinTimer')
        clearTimer('reconnectTimer')
        netRef.current.everConnected = true
        update((cur) => applySnapshot(cur, msg.snapshot))
        return
      }

      case 'busy': {
        if (current.role !== 'client' || current.connection !== 'connecting') return
        clearTimer('joinTimer')
        update((cur) => ({
          ...cur,
          connection: 'error',
          error: 'That room already has two commanders in play.',
        }))
        window.setTimeout(() => cleanupNet(), 0)
        return
      }

      case 'ready': {
        update((cur) => {
          if (cur.stage !== 'setup' || cur.opponentReady) return cur
          const next = { ...cur, opponentReady: true }
          return next.myReady ? beginBattleState(next, next.role === 'host') : next
        })
        return
      }

      case 'shot': {
        const s = stateRef.current
        if (s.stage !== 'battle' || s.winner) return
        if (s.myFleet.length === 0) return
        const key = coordKey(msg.coord)
        if (key in s.incomingShots) return

        const result = applyShot(s.myFleet, s.incomingShots, msg.coord)
        const nextIncoming: ShotMap = { ...s.incomingShots, [key]: result.outcome }
        const gameOver = result.gameOver

        update((cur) => ({
          ...cur,
          incomingShots: nextIncoming,
          ...(gameOver ? { stage: 'gameover' as const, winner: 'opponent' as const } : {}),
        }))

        const reply: ResultMessage = {
          t: 'result',
          coord: msg.coord,
          outcome: result.outcome,
          shipId: result.shipId,
          sunkCells: result.sunkCells,
          gameOver,
          fleet: gameOver ? s.myFleet : undefined,
        }
        send(reply)
        playImpactSound(result.outcome)
        return
      }

      case 'result': {
        const s = stateRef.current
        if (s.stage !== 'battle') return
        const key = coordKey(msg.coord)
        if (key in s.outgoingShots) return

        const nextOutgoing: ShotMap = { ...s.outgoingShots, [key]: msg.outcome }
        let enemySunk = s.enemySunk
        if (
          msg.outcome === 'sunk' &&
          msg.shipId &&
          msg.sunkCells &&
          !s.enemySunk.some((ship) => ship.id === msg.shipId)
        ) {
          enemySunk = [...s.enemySunk, sunkShipFromCells(msg.shipId, msg.sunkCells)]
        }

        playImpactSound(msg.outcome)

        if (msg.gameOver) {
          update((cur) => ({
            ...cur,
            outgoingShots: nextOutgoing,
            pendingShot: null,
            enemySunk,
            stage: 'gameover',
            winner: 'me',
            turn: 'opponent',
            shotsLeft: 0,
            enemyFleetRevealed: msg.fleet ?? null,
          }))
          return
        }

        const remaining = Math.max(0, s.shotsLeft - 1)
        if (remaining > 0) {
          update((cur) => ({
            ...cur,
            outgoingShots: nextOutgoing,
            pendingShot: null,
            enemySunk,
            shotsLeft: remaining,
          }))
          return
        }

        update((cur) => ({
          ...cur,
          outgoingShots: nextOutgoing,
          pendingShot: null,
          enemySunk,
          shotsLeft: 0,
          turn: 'opponent',
        }))
        send({ t: 'turn-end' })
        return
      }

      case 'turn-end': {
        update((cur) => {
          if (cur.stage !== 'battle' || cur.winner) return cur
          return {
            ...cur,
            turn: 'me',
            shotsLeft: shotsForTurn(cur.myFleet, cur.incomingShots, cur.salvo),
          }
        })
        return
      }

      case 'emote': {
        update((cur) => ({
          ...cur,
          emote: { key: msg.key, from: 'opponent', id: (cur.emote?.id ?? 0) + 1 },
        }))
        soundEngine.play('emote')
        return
      }

      case 'rematch': {
        update((cur) => {
          if (cur.stage !== 'gameover') return cur
          const next = { ...cur, rematchTheirs: true }
          return next.rematchMine ? resetForRematch(next) : next
        })
        return
      }

      case 'ping': {
        send({ t: 'pong' })
        return
      }

      case 'pong':
        return
    }
  }

  /* ---------- Peer bootstrap ---------- */

  const startHostPeer = (code: string, name: string, session: number) => {
    const mod = peerModuleRef.current
    const PeerCtorRef: PeerCtor | undefined = mod?.Peer
    if (!PeerCtorRef) return
    if (session !== sessionRef.current) return

    const peer = new PeerCtorRef(peerIdFor(code), PEER_OPTIONS)
    netRef.current.peer = peer

    peer.on('open', () => {
      if (netRef.current.peer !== peer) return
      update((cur) =>
        cur.connection === 'hosting' && cur.code === code ? { ...cur, connection: 'waiting' } : cur,
      )
    })

    peer.on('connection', (conn) => {
      if (netRef.current.peer !== peer) return
      const current = stateRef.current
      const existing = netRef.current.conn
      if (
        existing &&
        existing !== conn &&
        existing.open &&
        current.connection === 'connected'
      ) {
        rejectConnection(conn)
        return
      }
      attachConnection(conn)
    })

    peer.on('disconnected', () => {
      if (netRef.current.peer !== peer) return
      window.setTimeout(() => {
        if (netRef.current.peer === peer && !peer.destroyed && peer.disconnected) {
          try {
            peer.reconnect()
          } catch {
            // PeerJS will keep trying.
          }
        }
      }, 900)
    })

    peer.on('error', (error: unknown) => {
      if (netRef.current.peer !== peer) return
      const type = (error as { type?: string } | null)?.type ?? ''

      if (type === 'unavailable-id') {
        const retries = netRef.current.idRetries + 1
        netRef.current.idRetries = retries
        netRef.current.peer = null
        try {
          peer.removeAllListeners()
          peer.destroy()
        } catch {
          // Ignore.
        }
        if (retries > 3 || session !== sessionRef.current) {
          update((cur) => ({
            ...cur,
            connection: 'error',
            error: 'Could not reserve a room code. Please try again.',
          }))
          return
        }
        const nextCode = generateRoomCode()
        netRef.current.code = nextCode
        update((cur) => ({ ...cur, code: nextCode, connection: 'hosting' }))
        startHostPeer(nextCode, name, session)
        return
      }

      if (
        type === 'network' ||
        type === 'server-error' ||
        type === 'socket-error' ||
        type === 'socket-closed'
      ) {
        if (stateRef.current.connection === 'hosting') {
          update((cur) => ({
            ...cur,
            connection: 'error',
            error: 'Could not reach the room relay. Check your connection and try again.',
          }))
        }
      }
    })
  }

  const dialHost = (code: string) => {
    const peer = netRef.current.peer
    if (!peer || peer.destroyed) return

    let conn: DataConnection
    try {
      conn = peer.connect(peerIdFor(code), { reliable: true })
    } catch {
      return
    }
    attachConnection(conn)
    conn.on('open', () => {
      if (netRef.current.conn !== conn) return
      send({ t: 'hello', name: stateRef.current.myName, resume: netRef.current.everConnected })
    })
  }

  /* ---------- Public API ---------- */

  const createRoom = useCallback(
    async ({ name, salvo }: { name: string; salvo: boolean }) => {
      teardown()
      const session = sessionRef.current
      const cleanName = cleanPlayerName(name)
      const code = generateRoomCode()

      update(() => ({
        ...createInitialOnlineState(),
        role: 'host',
        connection: 'hosting',
        code,
        salvo,
        myName: cleanName,
      }))
      netRef.current.role = 'host'
      netRef.current.code = code

      const mod = await loadPeerModule()
      if (session !== sessionRef.current) return
      if (!mod?.Peer) {
        update((cur) => ({
          ...cur,
          connection: 'error',
          error: 'Room networking failed to load. Check your connection and try again.',
        }))
        return
      }
      peerModuleRef.current = mod
      startHostPeer(code, cleanName, session)
    },
    [teardown, update],
  )

  const joinRoom = useCallback(
    async ({ code, name }: { code: string; name: string }) => {
      const cleanCode = normalizeRoomCode(code)
      const cleanName = cleanPlayerName(name)

      if (!isValidRoomCode(cleanCode)) {
        update((cur) => ({
          ...cur,
          connection: 'error',
          error: 'Room codes are 6 characters, like K7M2QX.',
        }))
        return
      }

      teardown()
      const session = sessionRef.current

      update(() => ({
        ...createInitialOnlineState(),
        role: 'client',
        connection: 'connecting',
        code: cleanCode,
        myName: cleanName,
      }))
      netRef.current.role = 'client'
      netRef.current.code = cleanCode

      const mod = await loadPeerModule()
      if (session !== sessionRef.current) return
      if (!mod?.Peer) {
        update((cur) => ({
          ...cur,
          connection: 'error',
          error: 'Room networking failed to load. Check your connection and try again.',
        }))
        return
      }
      peerModuleRef.current = mod

      const PeerCtorRef: PeerCtor = mod.Peer
      const peer = new PeerCtorRef(PEER_OPTIONS)
      netRef.current.peer = peer

      netRef.current.joinTimer = window.setTimeout(() => {
        netRef.current.joinTimer = null
        if (stateRef.current.connection === 'connecting') {
          update((cur) => ({
            ...cur,
            connection: 'error',
            error: 'No answer from that room. Check the code and try again.',
          }))
          cleanupNet()
        }
      }, JOIN_TIMEOUT_MS)

      peer.on('open', () => {
        if (netRef.current.peer !== peer) return
        if (stateRef.current.connection === 'connecting') dialHost(cleanCode)
      })

      peer.on('disconnected', () => {
        if (netRef.current.peer !== peer) return
        window.setTimeout(() => {
          if (netRef.current.peer === peer && !peer.destroyed && peer.disconnected) {
            try {
              peer.reconnect()
            } catch {
              // PeerJS will keep trying.
            }
          }
        }, 900)
      })

      peer.on('error', (error: unknown) => {
        if (netRef.current.peer !== peer) return
        const type = (error as { type?: string } | null)?.type ?? ''
        const current = stateRef.current

        if (type === 'peer-unavailable') {
          if (current.connection === 'connecting' && !netRef.current.everConnected) {
            clearTimer('joinTimer')
            update((cur) => ({
              ...cur,
              connection: 'error',
              error: `No open room found for code ${cleanCode}.`,
            }))
            cleanupNet()
          }
          return
        }

        if (
          (type === 'network' ||
            type === 'server-error' ||
            type === 'socket-error' ||
            type === 'socket-closed') &&
          current.connection === 'connecting' &&
          !netRef.current.everConnected
        ) {
          // PeerJS retries the signalling socket; the join timeout reports failure if it never opens.
        }
      })
    },
    [cleanupNet, update, teardown],
  )

  const leaveRoom = useCallback(() => {
    teardown()
    update(() => createInitialOnlineState())
  }, [teardown, update])

  const readyUp = useCallback(
    (fleet: PlacedShip[]) => {
      const s = stateRef.current
      if (s.stage !== 'setup' || s.myReady || fleet.length !== FLEET.length) return
      soundEngine.play('ready')
      update((cur) => {
        if (cur.stage !== 'setup' || cur.myReady) return cur
        const next = { ...cur, myFleet: fleet, myReady: true }
        return next.opponentReady ? beginBattleState(next, next.role === 'host') : next
      })
      send({ t: 'ready' })
    },
    [send, update],
  )

  const fire = useCallback(
    (coord: Coord) => {
      const s = stateRef.current
      if (s.stage !== 'battle' || s.winner) return
      if (s.turn !== 'me' || s.pendingShot || s.shotsLeft <= 0) return
      if (!isInsideBoard(coord)) return
      if (coordKey(coord) in s.outgoingShots) {
        soundEngine.play('click')
        return
      }
      soundEngine.play('cannon')
      update((cur) => ({ ...cur, pendingShot: coord }))
      const sent = send({ t: 'shot', coord })
      if (!sent) update((cur) => ({ ...cur, pendingShot: null }))
    },
    [send, update],
  )

  const sendEmote = useCallback(
    (key: string) => {
      if (!EMOTE_KEYS.has(key)) return
      const s = stateRef.current
      if (s.connection !== 'connected') return
      soundEngine.play('click')
      update((cur) => ({
        ...cur,
        emote: { key, from: 'me', id: (cur.emote?.id ?? 0) + 1 },
      }))
      send({ t: 'emote', key })
    },
    [send, update],
  )

  const requestRematch = useCallback(() => {
    const s = stateRef.current
    if (s.stage !== 'gameover' || s.rematchMine) return
    update((cur) => {
      if (cur.stage !== 'gameover' || cur.rematchMine) return cur
      const next = { ...cur, rematchMine: true }
      return next.rematchTheirs ? resetForRematch(next) : next
    })
    send({ t: 'rematch' })
  }, [send, update])

  // While connected, trade heartbeats and treat prolonged silence as a dead channel.
  const connected = state.connection === 'connected'

  useEffect(() => {
    if (!connected) return

    const pingTimer = window.setInterval(() => {
      send({ t: 'ping' })
    }, HEARTBEAT_MS)

    const watchdog = window.setInterval(() => {
      const current = stateRef.current
      if (current.connection !== 'connected') return
      const limit = current.role === 'host' ? HOST_STALE_MS : CLIENT_STALE_MS
      if (Date.now() - netRef.current.lastSeen > limit) {
        handleStaleConnection()
      }
    }, WATCHDOG_MS)

    return () => {
      window.clearInterval(pingTimer)
      window.clearInterval(watchdog)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers read refs only
  }, [connected, send])

  useEffect(() => {
    return () => {
      sessionRef.current += 1
      cleanupNet()
    }
  }, [cleanupNet])

  return {
    state,
    createRoom,
    joinRoom,
    leaveRoom,
    readyUp,
    fire,
    sendEmote,
    requestRematch,
  }
}

export type UseOnlineRoomReturn = ReturnType<typeof useOnlineRoom>
