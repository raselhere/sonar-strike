'use client'

import { Check, Eraser, RotateCw, Shuffle } from 'lucide-react'

import {
  FLEET,
  type Orientation,
  type PlacedShip,
  type ShipId,
} from '@/lib/battleship/rules'
import { cn } from '@/lib/utils'

interface ShipDockProps {
  placed: readonly PlacedShip[]
  selectedId: ShipId | null
  orientation: Orientation
  onSelect: (id: ShipId) => void
  onRotate: () => void
  onRandomize: () => void
  onClear: () => void
  disabled?: boolean
}

export function ShipDock({
  placed,
  selectedId,
  orientation,
  onSelect,
  onRotate,
  onRandomize,
  onClear,
  disabled = false,
}: ShipDockProps) {
  return (
    <div className="panel flex flex-col gap-4 rounded-xl p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
          Fleet Dock
        </h2>
        <button
          type="button"
          onClick={onRotate}
          disabled={disabled}
          aria-label={`Rotate ship, currently ${orientation}`}
          className="inline-flex h-8 shrink-0 items-center gap-2 rounded-md border border-border bg-secondary/50 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-secondary-foreground transition-colors hover:border-primary/60 hover:text-primary disabled:opacity-40"
        >
          <RotateCw className="size-3.5" />
          <span>{orientation === 'horizontal' ? 'Horizontal' : 'Vertical'}</span>
          <kbd className="rounded-sm border border-border bg-background px-1 py-px text-[10px] font-semibold text-muted-foreground">
            R
          </kbd>
        </button>
      </div>

      <ul className="flex flex-col gap-1.5">
        {FLEET.map((spec) => {
          const isPlaced = placed.some((ship) => ship.id === spec.id)
          const selected = selectedId === spec.id
          return (
            <li key={spec.id}>
              <button
                type="button"
                onClick={() => onSelect(spec.id)}
                disabled={disabled}
                aria-pressed={selected}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-all',
                  selected
                    ? 'border-primary bg-primary/10 shadow-[0_0_0_1px_var(--primary),0_0_20px_-6px_var(--glow-primary)]'
                    : 'border-border/70 bg-secondary/25 hover:border-primary/50 hover:bg-secondary/60',
                  isPlaced && !selected && 'opacity-60 hover:opacity-100',
                )}
              >
                <span className="flex shrink-0 items-center gap-[2px]" aria-hidden>
                  {Array.from({ length: spec.length }).map((_, index) => (
                    <span
                      key={index}
                      className={cn(
                        'h-3.5 w-2.5 rounded-[2px] transition-colors',
                        selected
                          ? 'bg-primary'
                          : isPlaced
                            ? 'bg-muted-foreground/45'
                            : 'bg-primary/55',
                      )}
                    />
                  ))}
                </span>
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate font-display text-sm font-semibold uppercase tracking-wide',
                    isPlaced && !selected ? 'text-muted-foreground' : 'text-foreground',
                  )}
                >
                  {spec.name}
                </span>
                {isPlaced ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
                    <Check className="size-3" />
                    Set
                  </span>
                ) : (
                  <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                    {spec.length} cells
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRandomize}
          disabled={disabled}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border bg-secondary/50 px-3 text-[11px] font-semibold uppercase tracking-wider text-secondary-foreground transition-colors hover:border-primary/60 hover:text-primary disabled:opacity-40"
        >
          <Shuffle className="size-3.5" />
          Randomize
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={disabled || placed.length === 0}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border bg-secondary/50 px-3 text-[11px] font-semibold uppercase tracking-wider text-secondary-foreground transition-colors hover:border-destructive/60 hover:text-destructive disabled:opacity-40"
        >
          <Eraser className="size-3.5" />
          Clear grid
        </button>
      </div>
    </div>
  )
}

export default ShipDock
