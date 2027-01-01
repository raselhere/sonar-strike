'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import {
  BOARD_SIZE,
  COLUMN_LABELS,
  ROW_LABELS,
  coordKey,
  coordLabel,
  getShipCells,
  isShipSunk,
  sameCoord,
  type Coord,
  type Orientation,
  type PlacedShip,
  type ShipId,
  type ShotMap,
  type ShotOutcome,
  type SunkShip,
} from '@/lib/battleship/rules'
import { cn } from '@/lib/utils'

export interface ShipRender {
  id: ShipId
  name: string
  col: number
  row: number
  orientation: Orientation
  length: number
  cells: Coord[]
  state: 'alive' | 'sunk'
}

export interface GridPing {
  coord: Coord
  id: number
  outcome: ShotOutcome
}

export interface GridPreview {
  cells: Coord[]
  valid: boolean
}

export interface GridProps {
  label: string
  ships?: readonly ShipRender[]
  shots?: ShotMap
  interactive?: boolean
  disabled?: boolean
  showSweep?: boolean
  preview?: GridPreview | null
  pending?: Coord | null
  ping?: GridPing | null
  onCellClick?: (coord: Coord) => void
  onCellHover?: (coord: Coord | null) => void
  cellLabel?: (coord: Coord) => string
  className?: string
}

export function fleetToShipRenders(
  fleet: readonly PlacedShip[],
  shots: ShotMap,
): ShipRender[] {
  return fleet.map((ship) => ({
    id: ship.id,
    name: ship.name,
    col: ship.col,
    row: ship.row,
    orientation: ship.orientation,
    length: ship.length,
    cells: getShipCells(ship),
    state: isShipSunk(ship, shots) ? 'sunk' : 'alive',
  }))
}

export function sunkShipsToRenders(sunk: readonly SunkShip[]): ShipRender[] {
  return sunk.map((ship) => ({
    id: ship.id,
    name: ship.name,
    col: ship.col,
    row: ship.row,
    orientation: ship.orientation,
    length: ship.length,
    cells: ship.cells,
    state: 'sunk' as const,
  }))
}

const HIT_RAYS = Array.from({ length: 8 }, (_, index) => {
  const angle = (index * Math.PI) / 4
  const inner = 5.6
  const outer = index % 2 === 0 ? 10.4 : 8.8
  return {
    x1: (12 + Math.cos(angle) * inner).toFixed(2),
    y1: (12 + Math.sin(angle) * inner).toFixed(2),
    x2: (12 + Math.cos(angle) * outer).toFixed(2),
    y2: (12 + Math.sin(angle) * outer).toFixed(2),
  }
})

function ShotMarker({ outcome }: { outcome: ShotOutcome }) {
  if (outcome === 'miss') {
    return (
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <svg viewBox="0 0 24 24" className="h-[60%] w-[60%] text-miss">
          <circle cx="12" cy="12" r="2.2" fill="currentColor" />
          <circle
            cx="12"
            cy="12"
            r="5.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            opacity="0.5"
          />
        </svg>
      </span>
    )
  }

  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[86%] w-[86%] animate-hit-pop text-hit"
        style={{ filter: 'drop-shadow(0 0 4px var(--glow-hit))' }}
      >
        <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          {HIT_RAYS.map((ray, index) => (
            <line key={index} x1={ray.x1} y1={ray.y1} x2={ray.x2} y2={ray.y2} />
          ))}
        </g>
        <circle cx="12" cy="12" r="3" fill="currentColor" />
        <circle cx="12" cy="12" r="1.2" fill="var(--hit-core)" />
      </svg>
    </span>
  )
}

function PendingReticle() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[82%] w-[82%] animate-pending-pulse text-primary"
        style={{ filter: 'drop-shadow(0 0 4px var(--glow-primary))' }}
      >
        <circle
          cx="12"
          cy="12"
          r="7.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.15"
          strokeDasharray="3.2 2.6"
        />
        <circle cx="12" cy="12" r="1.7" fill="currentColor" />
      </svg>
    </span>
  )
}

function ShipArt({
  ship,
  fill,
  detail,
}: {
  ship: ShipRender
  fill: string
  detail: string
}) {
  const W = ship.length * 10
  const sunk = ship.state === 'sunk'
  const hullDash = sunk ? '1.5 1.1' : undefined

  const hullPath = [
    'M 2 3.2',
    'Q 1.1 5 2 6.8',
    `L ${W - 4.8} 6.8`,
    `Q ${W - 0.5} 6.3 ${W - 0.5} 5`,
    `Q ${W - 0.5} 3.7 ${W - 4.8} 3.2`,
    'L 2 3.2',
    'Z',
  ].join(' ')

  const hull = (
    <path
      d={hullPath}
      fill={fill}
      stroke={detail}
      strokeWidth="0.26"
      strokeOpacity="0.55"
      strokeDasharray={hullDash}
    />
  )

  if (ship.id === 'submarine') {
    const cigar = [
      'M 2.6 5',
      'Q 2.6 3.1 6.2 3.1',
      `L ${W - 6} 3.1`,
      `Q ${W - 0.6} 3.4 ${W - 0.6} 5`,
      `Q ${W - 0.6} 6.6 ${W - 6} 6.9`,
      'L 6.2 6.9',
      'Q 2.6 6.9 2.6 5',
      'Z',
    ].join(' ')
    return (
      <g>
        <path
          d={cigar}
          fill={fill}
          stroke={detail}
          strokeWidth="0.26"
          strokeOpacity="0.55"
          strokeDasharray={hullDash}
        />
        <rect
          x={W * 0.4}
          y="1.7"
          width="5"
          height="2.7"
          rx="1"
          fill={fill}
          stroke={detail}
          strokeWidth="0.3"
        />
        <line
          x1={W * 0.4 + 2.5}
          y1="1.7"
          x2={W * 0.4 + 2.5}
          y2="0.8"
          stroke={detail}
          strokeWidth="0.4"
          strokeLinecap="round"
        />
        <circle cx={W * 0.78} cy="5" r="0.42" fill={detail} opacity="0.75" />
        <circle cx={W * 0.86} cy="5" r="0.42" fill={detail} opacity="0.75" />
      </g>
    )
  }

  if (ship.id === 'carrier') {
    return (
      <g>
        {hull}
        <line
          x1="3.6"
          y1="5"
          x2={W - 6}
          y2="5"
          stroke={detail}
          strokeWidth="0.5"
          strokeDasharray="1.4 1.1"
          opacity="0.85"
        />
        <rect x={W - 17} y="2.9" width="4.6" height="2.3" rx="0.5" fill={detail} />
        <line
          x1={W - 14.7}
          y1="2.9"
          x2={W - 14.7}
          y2="1.9"
          stroke={detail}
          strokeWidth="0.35"
          strokeLinecap="round"
        />
      </g>
    )
  }

  if (ship.id === 'battleship') {
    const bridgeX = W * 0.4
    return (
      <g>
        {hull}
        <rect x={bridgeX} y="2.4" width="6" height="3.4" rx="0.6" fill={detail} />
        <line
          x1={bridgeX + 3}
          y1="2.4"
          x2={bridgeX + 3}
          y2="1.3"
          stroke={detail}
          strokeWidth="0.36"
          strokeLinecap="round"
        />
        <circle cx="7.6" cy="5" r="1.5" fill={detail} />
        <line
          x1="6.4"
          y1="5"
          x2="3.2"
          y2="5"
          stroke={detail}
          strokeWidth="0.55"
          strokeLinecap="round"
        />
        <circle cx={W - 11} cy="5" r="1.5" fill={detail} />
        <line
          x1={W - 9.6}
          y1="5"
          x2={W - 6}
          y2="5"
          stroke={detail}
          strokeWidth="0.55"
          strokeLinecap="round"
        />
      </g>
    )
  }

  if (ship.id === 'cruiser') {
    const bridgeX = W * 0.34
    return (
      <g>
        {hull}
        <rect x={bridgeX} y="2.5" width="4.8" height="3" rx="0.5" fill={detail} />
        <line
          x1={bridgeX + 2.4}
          y1="2.5"
          x2={bridgeX + 2.4}
          y2="1.5"
          stroke={detail}
          strokeWidth="0.34"
          strokeLinecap="round"
        />
        <circle cx={W - 9.6} cy="5" r="1.3" fill={detail} />
        <line
          x1={W - 8.5}
          y1="5"
          x2={W - 5.4}
          y2="5"
          stroke={detail}
          strokeWidth="0.5"
          strokeLinecap="round"
        />
        <circle cx="4.4" cy="5.6" r="0.36" fill={detail} opacity="0.75" />
        <circle cx="6.2" cy="5.6" r="0.36" fill={detail} opacity="0.75" />
      </g>
    )
  }

  // Destroyer
  return (
    <g>
      {hull}
      <rect x="7.2" y="2.5" width="3.6" height="2.6" rx="0.5" fill={detail} />
      <line
        x1="9"
        y1="2.5"
        x2="9"
        y2="1.5"
        stroke={detail}
        strokeWidth="0.34"
        strokeLinecap="round"
      />
      <circle cx={W - 5.6} cy="5" r="1.05" fill={detail} />
    </g>
  )
}

function ShipSegment({ ship, index }: { ship: ShipRender; index: number }) {
  const horizontal = ship.orientation === 'horizontal'
  const sunk = ship.state === 'sunk'
  const viewBox = horizontal ? `${index * 10} 0 10 10` : `0 ${index * 10} 10 10`
  const fill = sunk ? 'var(--ship-wreck-fill)' : 'var(--ship-fill)'
  const detail = sunk ? 'var(--ship-wreck-detail)' : 'var(--ship-detail)'

  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={viewBox}
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <g transform={horizontal ? undefined : 'translate(10 0) rotate(90)'}>
        <ShipArt ship={ship} fill={fill} detail={detail} />
      </g>
    </svg>
  )
}

export function Grid({
  label,
  ships = [],
  shots = {},
  interactive = false,
  disabled = false,
  showSweep = true,
  preview = null,
  pending = null,
  ping = null,
  onCellClick,
  onCellHover,
  cellLabel,
  className,
}: GridProps) {
  const [focusCell, setFocusCell] = useState<Coord>({ col: 0, row: 0 })
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    if (!interactive || disabled) setHoverKey(null)
  }, [interactive, disabled])

  const handlePointerHover = (coord: Coord, key: string) => {
    if (hoverKey === key) return
    setHoverKey(key)
    onCellHover?.(coord)
  }

  const handlePointerLeave = (key: string) => {
    if (hoverKey !== key) return
    setHoverKey(null)
    onCellHover?.(null)
  }

  const shipCellMap = useMemo(() => {
    const map = new Map<string, { ship: ShipRender; index: number }>()
    for (const ship of ships) {
      ship.cells.forEach((cell, index) => map.set(coordKey(cell), { ship, index }))
    }
    return map
  }, [ships])

  const previewKeys = useMemo(
    () => new Set((preview?.cells ?? []).map(coordKey)),
    [preview],
  )
  const previewValid = preview?.valid ?? true

  const moveFocus = (event: React.KeyboardEvent<HTMLButtonElement>, coord: Coord) => {
    let next: Coord | null = null
    switch (event.key) {
      case 'ArrowRight':
        next = { col: Math.min(BOARD_SIZE - 1, coord.col + 1), row: coord.row }
        break
      case 'ArrowLeft':
        next = { col: Math.max(0, coord.col - 1), row: coord.row }
        break
      case 'ArrowDown':
        next = { col: coord.col, row: Math.min(BOARD_SIZE - 1, coord.row + 1) }
        break
      case 'ArrowUp':
        next = { col: coord.col, row: Math.max(0, coord.row - 1) }
        break
      case 'Home':
        next = { col: 0, row: coord.row }
        break
      case 'End':
        next = { col: BOARD_SIZE - 1, row: coord.row }
        break
      default:
        return
    }
    event.preventDefault()
    setFocusCell(next)
    cellRefs.current[next.row * BOARD_SIZE + next.col]?.focus()
  }

  const cells: React.ReactNode[] = []
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const coord: Coord = { col, row }
      const key = coordKey(coord)
      const shot = shots[key]
      const shipInfo = shipCellMap.get(key)
      const isPreviewCell = previewKeys.has(key)
      const isPending = pending ? sameCoord(pending, coord) : false
      const pingHere = ping && sameCoord(ping.coord, coord) ? ping : null
      const isFocusable = focusCell.col === col && focusCell.row === row
      const isTargetable = interactive && !disabled && !shot

      const ariaLabel =
        cellLabel?.(coord) ??
        `${coordLabel(coord)}${shot ? `, ${shot}` : ''}${shipInfo ? `, ${shipInfo.ship.name}` : ''}`

      const content = (
        <>
          {shipInfo ? <ShipSegment ship={shipInfo.ship} index={shipInfo.index} /> : null}
          {shot ? <ShotMarker outcome={shot} /> : null}
          {isPending ? <PendingReticle /> : null}
          {isPreviewCell ? (
            <span
              aria-hidden
              className={cn(
                'pointer-events-none absolute inset-0',
                previewValid
                  ? 'bg-primary/40 shadow-[inset_0_0_0_1.5px_var(--primary)]'
                  : 'bg-destructive/45 shadow-[inset_0_0_0_1.5px_var(--destructive)]',
              )}
            />
          ) : null}
          {pingHere ? (
            <span
              key={pingHere.id}
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <span
                className={cn(
                  'absolute h-full w-full animate-ping-ring rounded-full border-2',
                  pingHere.outcome === 'miss' ? 'border-miss' : 'border-hit',
                )}
              />
              <span
                className={cn(
                  'absolute h-full w-full animate-ping-ring rounded-full border-2',
                  pingHere.outcome === 'miss' ? 'border-miss' : 'border-hit',
                )}
                style={{ animationDelay: '110ms' }}
              />
            </span>
          ) : null}
        </>
      )

      if (interactive) {
        cells.push(
          <button
            key={key}
            ref={(node) => {
              cellRefs.current[row * BOARD_SIZE + col] = node
            }}
            type="button"
            aria-label={ariaLabel}
            aria-disabled={disabled ? true : undefined}
            tabIndex={isFocusable ? 0 : -1}
            onClick={() => {
              if (!disabled) onCellClick?.(coord)
            }}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') handlePointerHover(coord, key)
            }}
            onPointerMove={(event) => {
              if (event.pointerType === 'mouse') handlePointerHover(coord, key)
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') handlePointerLeave(key)
            }}
            onFocus={() => {
              setFocusCell(coord)
              onCellHover?.(coord)
            }}
            onKeyDown={(event) => moveFocus(event, coord)}
            className={cn(
              'relative block h-full w-full appearance-none rounded-none border-0 bg-transparent p-0 outline-none',
              'focus-visible:z-20 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
              isTargetable
                ? 'cursor-crosshair focus-visible:bg-primary/15'
                : 'cursor-default',
              isTargetable && hoverKey === key ? 'bg-primary/15' : null,
            )}
          >
            {content}
            {isTargetable && hoverKey === key ? (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-[14%] border border-primary/70"
              />
            ) : null}
          </button>,
        )
      } else {
        cells.push(
          <div key={key} aria-label={ariaLabel} className="relative block h-full w-full">
            {content}
          </div>,
        )
      }
    }
  }

  return (
    <div className={cn('w-full select-none', className)} role="group" aria-label={label}>
      <div className="mb-1.5 flex">
        <div className="w-5 shrink-0" aria-hidden />
        <div className="grid min-w-0 flex-1 grid-cols-10" aria-hidden>
          {COLUMN_LABELS.map((columnLabel) => (
            <span
              key={columnLabel}
              className="text-center text-[10px] font-semibold leading-none tracking-[0.2em] text-muted-foreground"
            >
              {columnLabel}
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-stretch">
        <div className="mr-1 flex w-4 shrink-0 flex-col" aria-hidden>
          {ROW_LABELS.map((rowLabel) => (
            <span
              key={rowLabel}
              className="flex flex-1 items-center justify-end pr-0.5 text-[10px] font-semibold leading-none text-muted-foreground"
            >
              {rowLabel}
            </span>
          ))}
        </div>

        <div className="relative aspect-square min-w-0 flex-1 overflow-hidden rounded-[3px] border border-grid-strong bg-ocean">
          <div className="radar-only pointer-events-none absolute inset-0 z-0" aria-hidden>
            <div
              className={cn(
                'radar-sweep absolute inset-0',
                showSweep && 'motion-safe:animate-sweep',
              )}
            />
          </div>

          <div className="absolute inset-0 z-10 grid grid-cols-10 grid-rows-10">
            {cells}
          </div>

          <svg
            aria-hidden
            focusable="false"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <g stroke="var(--grid-line)">
              {Array.from({ length: BOARD_SIZE - 1 }, (_, index) => (
                <line
                  key={`v-${index}`}
                  x1={(index + 1) * 10}
                  y1="0"
                  x2={(index + 1) * 10}
                  y2="100"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {Array.from({ length: BOARD_SIZE - 1 }, (_, index) => (
                <line
                  key={`h-${index}`}
                  x1="0"
                  y1={(index + 1) * 10}
                  x2="100"
                  y2={(index + 1) * 10}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
            <g className="radar-only" fill="none" stroke="var(--grid-line-strong)" opacity="0.35">
              <circle cx="50" cy="50" r="21" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <circle cx="50" cy="50" r="41" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            </g>
          </svg>

          <div className="scope-vignette pointer-events-none absolute inset-0 z-30" aria-hidden />
        </div>
      </div>
    </div>
  )
}

export default Grid
