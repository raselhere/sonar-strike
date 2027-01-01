'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Anchor } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  FLEET,
  canPlace,
  coordLabel,
  findShipAt,
  getPreview,
  getShipCells,
  isInsideBoard,
  placeShip,
  randomFleet,
  type Coord,
  type Orientation,
  type PlacedShip,
  type ShipId,
} from '@/lib/battleship/rules'
import { soundEngine } from '@/lib/battleship/sound'
import { cn } from '@/lib/utils'

import { Grid, fleetToShipRenders, type GridPreview } from './Grid'
import { ShipDock } from './ShipDock'

interface FleetSetupProps {
  playerEyebrow: string
  playerLabel: string
  readyLabel: string
  exitLabel: string
  hint?: string
  notice?: ReactNode
  onReady: (fleet: PlacedShip[]) => void
  onExit: () => void
}

function shipName(id: ShipId): string {
  return FLEET.find((ship) => ship.id === id)?.name ?? 'Ship'
}

export function FleetSetup({
  playerEyebrow,
  playerLabel,
  readyLabel,
  exitLabel,
  hint,
  notice,
  onReady,
  onExit,
}: FleetSetupProps) {
  const [placed, setPlaced] = useState<PlacedShip[]>([])
  const [selectedId, setSelectedId] = useState<ShipId | null>(FLEET[0]?.id ?? null)
  const [orientation, setOrientation] = useState<Orientation>('horizontal')
  const [hover, setHover] = useState<Coord | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const messageTimer = useRef<number | null>(null)

  const selectedSpec = selectedId
    ? FLEET.find((ship) => ship.id === selectedId) ?? null
    : null

  const shipRenders = useMemo(() => fleetToShipRenders(placed, {}), [placed])

  const preview: GridPreview | null = useMemo(() => {
    if (!selectedSpec || !hover) return null
    return getPreview(selectedSpec, hover.col, hover.row, orientation, placed)
  }, [selectedSpec, hover, orientation, placed])

  const showMessage = useCallback((text: string) => {
    setMessage(text)
    if (messageTimer.current !== null) window.clearTimeout(messageTimer.current)
    messageTimer.current = window.setTimeout(() => setMessage(null), 2400)
  }, [])

  useEffect(() => {
    return () => {
      if (messageTimer.current !== null) window.clearTimeout(messageTimer.current)
    }
  }, [])

  const rotate = useCallback(() => {
    setOrientation((current) => (current === 'horizontal' ? 'vertical' : 'horizontal'))
    soundEngine.play('rotate')
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'r' && event.key !== 'R') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      rotate()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [rotate])

  const pickUp = useCallback((id: ShipId) => {
    setPlaced((current) => current.filter((ship) => ship.id !== id))
    setSelectedId(id)
    setHover(null)
    soundEngine.play('click')
    showMessage(`${shipName(id)} picked up — click the grid to redeploy it.`)
  }, [showMessage])

  const handleSelectShip = (id: ShipId) => {
    const isOnBoard = placed.some((ship) => ship.id === id)
    if (isOnBoard) {
      pickUp(id)
      return
    }
    setSelectedId(id)
    setHover(null)
    soundEngine.play('click')
  }

  const handleHover = (coord: Coord | null) => {
    setHover(coord)
  }

  const handleCellClick = (coord: Coord) => {
    if (selectedSpec) {
      const valid = canPlace(selectedSpec.length, orientation, coord.col, coord.row, placed)
      if (!valid) {
        const occupying = findShipAt(placed, coord)
        if (occupying) {
          pickUp(occupying.id)
          return
        }
        const cells = getShipCells({
          col: coord.col,
          row: coord.row,
          orientation,
          length: selectedSpec.length,
        })
        const outOfBounds = !cells.every(isInsideBoard)
        showMessage(
          outOfBounds
            ? `${coordLabel(coord)} is out of bounds for that heading — rotate or pick another cell.`
            : `${coordLabel(coord)} is already taken.`,
        )
        soundEngine.play('click')
        return
      }

      const nextPlaced = [...placed, placeShip(selectedSpec, coord.col, coord.row, orientation)]
      setPlaced(nextPlaced)
      setHover(null)
      const nextShip = FLEET.find((spec) => !nextPlaced.some((ship) => ship.id === spec.id))
      setSelectedId(nextShip ? nextShip.id : null)
      soundEngine.play('ping')
      if (!nextShip) showMessage('Fleet deployed — lock it in when you are ready.')
      return
    }

    const occupying = findShipAt(placed, coord)
    if (occupying) pickUp(occupying.id)
  }

  const randomize = () => {
    setPlaced(randomFleet())
    setSelectedId(null)
    setHover(null)
    setMessage(null)
    soundEngine.play('ping')
  }

  const clearGrid = () => {
    setPlaced([])
    setSelectedId(FLEET[0]?.id ?? null)
    setHover(null)
    setMessage(null)
    soundEngine.play('click')
  }

  const allPlaced = placed.length === FLEET.length

  return (
    <div className="w-full">
      {notice}

      <div className="stagger-in mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
        <section className="mx-auto w-full max-w-xl">
          <header className="mb-4 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="font-display text-[11px] font-semibold uppercase tracking-[0.32em] text-primary">
                {playerEyebrow}
              </p>
              <h1 className="mt-1 truncate font-display text-2xl font-bold uppercase tracking-wide sm:text-3xl">
                {playerLabel}
              </h1>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <span className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
                {placed.length}/{FLEET.length} placed
              </span>
              <span className="flex items-center gap-1" aria-hidden>
                {FLEET.map((spec) => (
                  <span
                    key={spec.id}
                    className={cn(
                      'h-1.5 w-4 rounded-full transition-colors',
                      placed.some((ship) => ship.id === spec.id) ? 'bg-primary' : 'bg-border',
                    )}
                  />
                ))}
              </span>
            </div>
          </header>

          <Grid
            label={`Fleet deployment grid for ${playerLabel}`}
            interactive
            ships={shipRenders}
            preview={preview}
            onCellClick={handleCellClick}
            onCellHover={handleHover}
            cellLabel={(coord) => {
              const ship = findShipAt(placed, coord)
              const base = `Place ship at ${coordLabel(coord)}`
              return ship ? `${coordLabel(coord)}, ${ship.name}` : base
            }}
          />

          <p
            role="status"
            aria-live="polite"
            className={cn(
              'mt-3 min-h-5 text-center text-xs leading-relaxed',
              message ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            {message ??
              (allPlaced
                ? 'All five ships are on the board — lock in when you are ready.'
                : hint) ??
              'Click a cell to deploy. Press R or use the dock to rotate. Click a deployed ship to move it.'}
          </p>
        </section>

        <aside className="mx-auto flex w-full max-w-xl flex-col gap-4 lg:mx-0">
          <ShipDock
            placed={placed}
            selectedId={selectedId}
            orientation={orientation}
            onSelect={handleSelectShip}
            onRotate={rotate}
            onRandomize={randomize}
            onClear={clearGrid}
          />

          <Button
            type="button"
            size="lg"
            disabled={!allPlaced}
            onClick={() => onReady(placed)}
            className="h-12 w-full rounded-lg font-display text-sm font-bold uppercase tracking-[0.2em]"
          >
            <Anchor className="size-4" />
            {readyLabel}
          </Button>

          <button
            type="button"
            onClick={onExit}
            className="mx-auto px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-destructive"
          >
            {exitLabel}
          </button>
        </aside>
      </div>
    </div>
  )
}

export default FleetSetup
