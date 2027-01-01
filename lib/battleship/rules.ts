export const BOARD_SIZE = 10

export const COLUMN_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const
export const ROW_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const

export type Orientation = 'horizontal' | 'vertical'
export type ShipId = 'carrier' | 'battleship' | 'cruiser' | 'submarine' | 'destroyer'

export interface ShipSpec {
  id: ShipId
  name: string
  length: number
}

export const FLEET: readonly ShipSpec[] = [
  { id: 'carrier', name: 'Carrier', length: 5 },
  { id: 'battleship', name: 'Battleship', length: 4 },
  { id: 'cruiser', name: 'Cruiser', length: 3 },
  { id: 'submarine', name: 'Submarine', length: 3 },
  { id: 'destroyer', name: 'Destroyer', length: 2 },
]

export const TOTAL_SHIP_CELLS = FLEET.reduce((sum, ship) => sum + ship.length, 0)

export interface Coord {
  col: number
  row: number
}

export interface PlacedShip {
  id: ShipId
  name: string
  length: number
  col: number
  row: number
  orientation: Orientation
}

export type ShotOutcome = 'miss' | 'hit' | 'sunk'
export type ShotMap = Record<string, ShotOutcome>

export interface SunkShip {
  id: ShipId
  name: string
  length: number
  col: number
  row: number
  orientation: Orientation
  cells: Coord[]
}

export interface ShotResult {
  coord: Coord
  outcome: ShotOutcome
  shipId?: ShipId
  sunkCells?: Coord[]
  gameOver: boolean
}

export interface FleetShipStatus {
  id: ShipId
  name: string
  length: number
  sunk: boolean
}

export function coordKey(coord: Coord): string {
  return `${coord.col},${coord.row}`
}

export function isInsideBoard(coord: Coord): boolean {
  return coord.col >= 0 && coord.col < BOARD_SIZE && coord.row >= 0 && coord.row < BOARD_SIZE
}

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.col === b.col && a.row === b.row
}

export function coordLabel(coord: Coord): string {
  return `${COLUMN_LABELS[coord.col] ?? '?'}${coord.row + 1}`
}

export function getShipCells(ship: {
  col: number
  row: number
  orientation: Orientation
  length: number
}): Coord[] {
  const cells: Coord[] = []
  for (let i = 0; i < ship.length; i += 1) {
    cells.push(
      ship.orientation === 'horizontal'
        ? { col: ship.col + i, row: ship.row }
        : { col: ship.col, row: ship.row + i },
    )
  }
  return cells
}

export function placeShip(
  spec: ShipSpec,
  col: number,
  row: number,
  orientation: Orientation,
): PlacedShip {
  return { id: spec.id, name: spec.name, length: spec.length, col, row, orientation }
}

export function canPlace(
  length: number,
  orientation: Orientation,
  col: number,
  row: number,
  ships: readonly PlacedShip[],
): boolean {
  const cells = getShipCells({ col, row, orientation, length })
  if (!cells.every(isInsideBoard)) return false
  const occupied = new Set<string>()
  for (const ship of ships) {
    for (const cell of getShipCells(ship)) occupied.add(coordKey(cell))
  }
  return cells.every((cell) => !occupied.has(coordKey(cell)))
}

export function getPreview(
  spec: ShipSpec,
  col: number,
  row: number,
  orientation: Orientation,
  ships: readonly PlacedShip[],
): { cells: Coord[]; valid: boolean } {
  return {
    cells: getShipCells({ col, row, orientation, length: spec.length }),
    valid: canPlace(spec.length, orientation, col, row, ships),
  }
}

export function findShipAt(fleet: readonly PlacedShip[], coord: Coord): PlacedShip | undefined {
  return fleet.find((ship) =>
    getShipCells(ship).some((cell) => sameCoord(cell, coord)),
  )
}

export function removeShipAt(
  fleet: readonly PlacedShip[],
  coord: Coord,
): { fleet: PlacedShip[]; removed: PlacedShip | null } {
  const target = findShipAt(fleet, coord)
  if (!target) return { fleet: [...fleet], removed: null }
  return { fleet: fleet.filter((ship) => ship.id !== target.id), removed: target }
}

export function randomFleet(random: () => number = Math.random): PlacedShip[] {
  const orientations: Orientation[] = ['horizontal', 'vertical']

  for (let attempt = 0; attempt < 400; attempt += 1) {
    const fleet: PlacedShip[] = []
    let allPlaced = true

    for (const spec of FLEET) {
      let placed = false
      for (let tries = 0; tries < 200; tries += 1) {
        const orientation = orientations[Math.floor(random() * 2)] ?? 'horizontal'
        const span = BOARD_SIZE - spec.length
        const col = Math.floor(random() * (orientation === 'horizontal' ? span + 1 : BOARD_SIZE))
        const row = Math.floor(random() * (orientation === 'horizontal' ? BOARD_SIZE : span + 1))
        if (canPlace(spec.length, orientation, col, row, fleet)) {
          fleet.push(placeShip(spec, col, row, orientation))
          placed = true
          break
        }
      }
      if (!placed) {
        allPlaced = false
        break
      }
    }

    if (allPlaced) return fleet
  }

  // Deterministic fallback layout; the random loop above virtually always succeeds first.
  return FLEET.map((spec, index) => placeShip(spec, 0, index * 2, 'horizontal'))
}

export function isShipSunk(ship: PlacedShip, shots: ShotMap): boolean {
  return getShipCells(ship).every((cell) => coordKey(cell) in shots)
}

export function allShipsSunk(fleet: readonly PlacedShip[], shots: ShotMap): boolean {
  return fleet.length > 0 && fleet.every((ship) => isShipSunk(ship, shots))
}

export function countSurvivingShips(fleet: readonly PlacedShip[], shots: ShotMap): number {
  return fleet.filter((ship) => !isShipSunk(ship, shots)).length
}

export function shotsForTurn(
  fleet: readonly PlacedShip[],
  shots: ShotMap,
  salvo: boolean,
): number {
  if (!salvo) return 1
  return Math.max(1, countSurvivingShips(fleet, shots))
}

export function applyShot(
  fleet: readonly PlacedShip[],
  shots: ShotMap,
  coord: Coord,
): ShotResult {
  const key = coordKey(coord)
  const existing = shots[key]
  if (existing) {
    return { coord, outcome: existing, gameOver: allShipsSunk(fleet, shots) }
  }

  const ship = findShipAt(fleet, coord)
  if (!ship) {
    return { coord, outcome: 'miss', gameOver: false }
  }

  const nextShots: ShotMap = { ...shots, [key]: 'hit' }
  const cells = getShipCells(ship)

  if (cells.every((cell) => coordKey(cell) in nextShots)) {
    return {
      coord,
      outcome: 'sunk',
      shipId: ship.id,
      sunkCells: cells,
      gameOver: allShipsSunk(fleet, nextShots),
    }
  }

  return { coord, outcome: 'hit', shipId: ship.id, gameOver: false }
}

export function toSunkShip(ship: PlacedShip): SunkShip {
  return {
    id: ship.id,
    name: ship.name,
    length: ship.length,
    col: ship.col,
    row: ship.row,
    orientation: ship.orientation,
    cells: getShipCells(ship),
  }
}

export function sunkShipFromCells(id: ShipId, cells: Coord[]): SunkShip {
  const spec = FLEET.find((ship) => ship.id === id)
  const sorted = [...cells].sort((a, b) => a.col - b.col || a.row - b.row)
  const horizontal = sorted.length < 2 || sorted.every((cell) => cell.row === sorted[0].row)
  const anchor = sorted[0]
  if (!anchor) {
    return {
      id,
      name: spec?.name ?? id,
      length: cells.length,
      col: 0,
      row: 0,
      orientation: 'horizontal',
      cells: [],
    }
  }
  return {
    id,
    name: spec?.name ?? id,
    length: cells.length,
    col: anchor.col,
    row: anchor.row,
    orientation: horizontal ? 'horizontal' : 'vertical',
    cells: sorted,
  }
}

export function getSunkShips(fleet: readonly PlacedShip[], shots: ShotMap): SunkShip[] {
  return fleet.filter((ship) => isShipSunk(ship, shots)).map(toSunkShip)
}

export function getFleetStatus(
  fleet: readonly PlacedShip[],
  shots: ShotMap,
): FleetShipStatus[] {
  return FLEET.map((spec) => {
    const placed = fleet.find((ship) => ship.id === spec.id)
    return {
      id: spec.id,
      name: spec.name,
      length: spec.length,
      sunk: placed ? isShipSunk(placed, shots) : false,
    }
  })
}

export function getFleetStatusFromSunk(sunkIds: readonly ShipId[]): FleetShipStatus[] {
  return FLEET.map((spec) => ({
    id: spec.id,
    name: spec.name,
    length: spec.length,
    sunk: sunkIds.includes(spec.id),
  }))
}
