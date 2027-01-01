import {
  BOARD_SIZE,
  type Coord,
  type ShotMap,
  type ShotOutcome,
  coordKey,
  isInsideBoard,
  sameCoord,
} from './rules'

export type AiDifficulty = 'easy' | 'smart'

export interface AiMemory {
  /** Hits the AI has scored on ships it has not yet finished off. */
  unresolvedHits: Coord[]
}

export function createAiMemory(): AiMemory {
  return { unresolvedHits: [] }
}

export function recordAiOutcome(
  memory: AiMemory,
  coord: Coord,
  outcome: ShotOutcome,
  sunkCells?: Coord[],
): AiMemory {
  if (outcome === 'miss') return memory

  if (outcome === 'hit') {
    const withoutCurrent = memory.unresolvedHits.filter((hit) => !sameCoord(hit, coord))
    return { unresolvedHits: [...withoutCurrent, coord] }
  }

  const cleared = new Set<string>((sunkCells ?? [coord]).map(coordKey))
  cleared.add(coordKey(coord))
  return {
    unresolvedHits: memory.unresolvedHits.filter((hit) => !cleared.has(coordKey(hit))),
  }
}

function allCells(): Coord[] {
  const cells: Coord[] = []
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) cells.push({ col, row })
  }
  return cells
}

function contiguousRuns(values: number[]): number[][] {
  const sorted = Array.from(new Set(values)).sort((a, b) => a - b)
  const runs: number[][] = []
  for (const value of sorted) {
    const currentRun = runs[runs.length - 1]
    if (currentRun && value === currentRun[currentRun.length - 1] + 1) {
      currentRun.push(value)
    } else {
      runs.push([value])
    }
  }
  return runs
}

function smartCandidates(hits: readonly Coord[], shots: ShotMap): Coord[] {
  const untried = (col: number, row: number) =>
    isInsideBoard({ col, row }) && !(`${col},${row}` in shots)

  const lineCandidates: Coord[] = []
  const neighborCandidates: Coord[] = []

  const addCandidate = (list: Coord[], col: number, row: number) => {
    if (!untried(col, row)) return
    if (list.some((cell) => cell.col === col && cell.row === row)) return
    list.push({ col, row })
  }

  const rows = new Map<number, number[]>()
  const cols = new Map<number, number[]>()

  for (const hit of hits) {
    const rowValues = rows.get(hit.row) ?? []
    rowValues.push(hit.col)
    rows.set(hit.row, rowValues)

    const colValues = cols.get(hit.col) ?? []
    colValues.push(hit.row)
    cols.set(hit.col, colValues)
  }

  for (const [row, values] of rows) {
    for (const run of contiguousRuns(values)) {
      if (run.length >= 2) {
        const first = run[0]
        const last = run[run.length - 1]
        addCandidate(lineCandidates, first - 1, row)
        addCandidate(lineCandidates, last + 1, row)
      }
    }
  }

  for (const [col, values] of cols) {
    for (const run of contiguousRuns(values)) {
      if (run.length >= 2) {
        const first = run[0]
        const last = run[run.length - 1]
        addCandidate(lineCandidates, col, first - 1)
        addCandidate(lineCandidates, col, last + 1)
      }
    }
  }

  if (lineCandidates.length > 0) return lineCandidates

  const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
  for (const hit of hits) {
    for (const [dc, dr] of directions) {
      addCandidate(neighborCandidates, hit.col + dc, hit.row + dr)
    }
  }

  return neighborCandidates
}

function pickRandom<T>(items: readonly T[], random: () => number): T {
  const index = Math.min(items.length - 1, Math.floor(random() * items.length))
  return items[Math.max(0, index)]
}

export function chooseAiShot(
  memory: AiMemory,
  shots: ShotMap,
  difficulty: AiDifficulty,
  random: () => number = Math.random,
): Coord {
  const untried = allCells().filter((cell) => !(coordKey(cell) in shots))

  if (difficulty === 'easy') {
    return untried.length > 0 ? pickRandom(untried, random) : { col: 0, row: 0 }
  }

  const candidates = smartCandidates(memory.unresolvedHits, shots)
  if (candidates.length > 0) return pickRandom(candidates, random)

  const parity = untried.filter((cell) => (cell.col + cell.row) % 2 === 0)
  if (parity.length > 0) return pickRandom(parity, random)

  return untried.length > 0 ? pickRandom(untried, random) : { col: 0, row: 0 }
}
