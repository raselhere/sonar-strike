'use client'

import { useCallback, useEffect, useReducer, useRef } from 'react'

import {
  createAiMemory,
  chooseAiShot,
  recordAiOutcome,
  type AiDifficulty,
  type AiMemory,
} from '@/lib/battleship/ai'
import {
  applyShot,
  coordKey,
  randomFleet,
  shotsForTurn,
  type Coord,
  type PlacedShip,
  type ShipId,
  type ShotMap,
  type ShotOutcome,
} from '@/lib/battleship/rules'
import { soundEngine } from '@/lib/battleship/sound'

export type LocalMode = 'ai' | 'passplay'
export type Seat = 'p1' | 'p2'

export interface LocalConfig {
  mode: LocalMode
  difficulty: AiDifficulty
  salvo: boolean
  names: Record<Seat, string>
}

export interface LocalEvent {
  id: number
  coord: Coord
  outcome: ShotOutcome
  shooter: Seat
  shipId?: ShipId
  shipName?: string
  gameOver: boolean
}

export interface CurtainState {
  kind: 'setup' | 'battle'
  nextSeat: Seat
}

export interface LocalGameState {
  config: LocalConfig | null
  phase: 'idle' | 'setup' | 'battle' | 'over'
  setupSeat: Seat
  fleets: Record<Seat, PlacedShip[]>
  /** shots[seat] holds every shot fired at that seat's fleet. */
  shots: Record<Seat, ShotMap>
  turn: Seat
  shotsLeft: number
  winner: Seat | null
  curtain: CurtainState | null
  ai: AiMemory
  event: LocalEvent | null
  eventSeq: number
}

type Action =
  | { type: 'start'; config: LocalConfig; aiFleet: PlacedShip[] }
  | { type: 'submit-fleet'; fleet: PlacedShip[] }
  | { type: 'fire'; coord: Coord }
  | { type: 'ai-fire'; coord: Coord }
  | { type: 'reveal' }
  | { type: 'rematch'; aiFleet: PlacedShip[] }
  | { type: 'quit' }

const initialShots = (): Record<Seat, ShotMap> => ({ p1: {}, p2: {} })

const initialState: LocalGameState = {
  config: null,
  phase: 'idle',
  setupSeat: 'p1',
  fleets: { p1: [], p2: [] },
  shots: initialShots(),
  turn: 'p1',
  shotsLeft: 1,
  winner: null,
  curtain: null,
  ai: createAiMemory(),
  event: null,
  eventSeq: 0,
}

function other(seat: Seat): Seat {
  return seat === 'p1' ? 'p2' : 'p1'
}

function freshGame(config: LocalConfig, aiFleet: PlacedShip[]): LocalGameState {
  return {
    config,
    phase: 'setup',
    setupSeat: 'p1',
    fleets: { p1: [], p2: aiFleet },
    shots: initialShots(),
    turn: 'p1',
    shotsLeft: 1,
    winner: null,
    curtain: null,
    ai: createAiMemory(),
    event: null,
    eventSeq: 0,
  }
}

function battleShotsLeft(state: LocalGameState, seat: Seat): number {
  return shotsForTurn(
    state.fleets[seat],
    state.shots[seat],
    state.config?.salvo ?? false,
  )
}

function resolveShot(state: LocalGameState, shooter: Seat, coord: Coord): LocalGameState {
  const config = state.config
  if (!config || state.phase !== 'battle' || state.winner || state.curtain) return state
  if (state.turn !== shooter) return state

  const target = other(shooter)
  const targetFleet = state.fleets[target]
  const targetShots = state.shots[target]
  const key = coordKey(coord)
  if (key in targetShots) return state

  const result = applyShot(targetFleet, targetShots, coord)
  const ship = result.shipId ? targetFleet.find((item) => item.id === result.shipId) : undefined
  const nextSeq = state.eventSeq + 1

  const next: LocalGameState = {
    ...state,
    shots: {
      ...state.shots,
      [target]: { ...targetShots, [key]: result.outcome },
    },
    ai:
      shooter === 'p2' && config.mode === 'ai'
        ? recordAiOutcome(state.ai, coord, result.outcome, result.sunkCells)
        : state.ai,
    event: {
      id: nextSeq,
      coord,
      outcome: result.outcome,
      shooter,
      shipId: result.shipId,
      shipName: ship?.name,
      gameOver: result.gameOver,
    },
    eventSeq: nextSeq,
  }

  if (result.gameOver) {
    return { ...next, phase: 'over', winner: shooter, curtain: null, shotsLeft: 0 }
  }

  const shotsLeft = state.shotsLeft - 1
  if (shotsLeft > 0) {
    return { ...next, shotsLeft }
  }

  if (config.mode === 'ai') {
    const nextSeat: Seat = shooter === 'p1' ? 'p2' : 'p1'
    const handoff = { ...next, turn: nextSeat, shotsLeft: 0 }
    return { ...handoff, shotsLeft: battleShotsLeft(handoff, nextSeat) }
  }

  return { ...next, shotsLeft: 0, curtain: { kind: 'battle', nextSeat: target } }
}

function reducer(state: LocalGameState, action: Action): LocalGameState {
  switch (action.type) {
    case 'start':
      return freshGame(action.config, action.aiFleet)

    case 'rematch':
      return state.config ? freshGame(state.config, action.aiFleet) : state

    case 'quit':
      return initialState

    case 'submit-fleet': {
      if (state.phase !== 'setup' || !state.config || state.curtain) return state
      const seat = state.setupSeat
      const next: LocalGameState = {
        ...state,
        fleets: { ...state.fleets, [seat]: action.fleet },
      }

      if (state.config.mode === 'ai') {
        const started: LocalGameState = { ...next, phase: 'battle', turn: 'p1', shotsLeft: 0 }
        return { ...started, shotsLeft: battleShotsLeft(started, 'p1') }
      }

      if (seat === 'p1') {
        return { ...next, curtain: { kind: 'setup', nextSeat: 'p2' } }
      }

      const started: LocalGameState = { ...next, phase: 'battle', turn: 'p1', shotsLeft: 0 }
      return {
        ...started,
        shotsLeft: battleShotsLeft(started, 'p1'),
        curtain: { kind: 'battle', nextSeat: 'p1' },
      }
    }

    case 'fire': {
      if (!state.config || state.curtain) return state
      const shooter: Seat = state.config.mode === 'ai' ? 'p1' : state.turn
      if (state.config.mode === 'ai' && state.turn !== 'p1') return state
      return resolveShot(state, shooter, action.coord)
    }

    case 'ai-fire': {
      if (!state.config || state.config.mode !== 'ai') return state
      if (state.turn !== 'p2') return state
      return resolveShot(state, 'p2', action.coord)
    }

    case 'reveal': {
      const curtain = state.curtain
      if (!curtain) return state
      if (curtain.kind === 'setup') {
        return { ...state, curtain: null, setupSeat: curtain.nextSeat }
      }
      const cleared = { ...state, curtain: null, turn: curtain.nextSeat }
      return { ...cleared, shotsLeft: battleShotsLeft(cleared, curtain.nextSeat) }
    }

    default:
      return state
  }
}

function playShotSounds(outcome: ShotOutcome) {
  soundEngine.play('cannon')
  window.setTimeout(() => {
    if (outcome === 'miss') {
      soundEngine.play('splash')
    } else if (outcome === 'hit') {
      soundEngine.play('explosion')
    } else {
      soundEngine.play('explosion')
      window.setTimeout(() => soundEngine.play('sink'), 190)
    }
  }, 120)
}

export function useLocalGame() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const stateRef = useRef(state)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const start = useCallback((config: LocalConfig) => {
    dispatch({
      type: 'start',
      config,
      aiFleet: config.mode === 'ai' ? randomFleet() : [],
    })
  }, [])

  const submitFleet = useCallback((fleet: PlacedShip[]) => {
    soundEngine.play('ready')
    dispatch({ type: 'submit-fleet', fleet })
  }, [])

  const fire = useCallback((coord: Coord) => {
    const current = stateRef.current
    const config = current.config
    if (!config || current.phase !== 'battle' || current.winner || current.curtain) return
    if (config.mode === 'ai' && current.turn !== 'p1') return

    const shooter: Seat = config.mode === 'ai' ? 'p1' : current.turn
    if (current.turn !== shooter) return
    const target = other(shooter)
    if (coordKey(coord) in current.shots[target]) {
      soundEngine.play('click')
      return
    }

    const result = applyShot(current.fleets[target], current.shots[target], coord)
    playShotSounds(result.outcome)
    dispatch({ type: 'fire', coord })
  }, [])

  const reveal = useCallback(() => {
    soundEngine.play('click')
    dispatch({ type: 'reveal' })
  }, [])

  const rematch = useCallback(() => {
    const config = stateRef.current.config
    dispatch({
      type: 'rematch',
      aiFleet: config?.mode === 'ai' ? randomFleet() : [],
    })
  }, [])

  const quit = useCallback(() => {
    dispatch({ type: 'quit' })
  }, [])

  // The AI takes its shots one at a time with a readable pause between them.
  useEffect(() => {
    if (state.phase !== 'battle' || !state.config || state.config.mode !== 'ai') return
    if (state.turn !== 'p2' || state.winner) return

    const timer = window.setTimeout(() => {
      const current = stateRef.current
      if (
        current.phase !== 'battle' ||
        !current.config ||
        current.config.mode !== 'ai' ||
        current.turn !== 'p2' ||
        current.winner ||
        current.curtain
      ) {
        return
      }

      const coord = chooseAiShot(current.ai, current.shots.p1, current.config.difficulty)
      if (coordKey(coord) in current.shots.p1) return
      const result = applyShot(current.fleets.p1, current.shots.p1, coord)
      playShotSounds(result.outcome)
      dispatch({ type: 'ai-fire', coord })
    }, 880)

    return () => window.clearTimeout(timer)
  }, [state.phase, state.config, state.turn, state.winner, state.eventSeq, state.curtain])

  useEffect(() => {
    if (state.phase !== 'over' || !state.config) return
    const lost = state.config.mode === 'ai' && state.winner === 'p2'
    soundEngine.play(lost ? 'defeat' : 'victory')
  }, [state.phase, state.config, state.winner])

  const config = state.config
  const viewSeat: Seat = !config
    ? 'p1'
    : config.mode === 'ai'
      ? 'p1'
      : state.phase === 'setup'
        ? state.setupSeat
        : state.phase === 'over'
          ? (state.winner ?? state.turn)
          : state.turn

  const aiThinking =
    config?.mode === 'ai' &&
    state.phase === 'battle' &&
    state.turn === 'p2' &&
    !state.winner

  return {
    state,
    config,
    phase: state.phase,
    viewSeat,
    aiThinking,
    start,
    submitFleet,
    fire,
    reveal,
    rematch,
    quit,
  }
}

export type UseLocalGameReturn = ReturnType<typeof useLocalGame>
