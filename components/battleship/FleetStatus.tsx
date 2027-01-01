'use client'

import type { FleetShipStatus } from '@/lib/battleship/rules'
import { cn } from '@/lib/utils'

interface FleetStatusProps {
  title: string
  ships: readonly FleetShipStatus[]
  className?: string
  compact?: boolean
}

export function FleetStatus({ title, ships, className, compact = false }: FleetStatusProps) {
  const sunkCount = ships.filter((ship) => ship.sunk).length
  const afloatCount = ships.length - sunkCount

  return (
    <section className={cn('panel rounded-xl p-4', className)} aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
          {title}
        </h3>
        <span className="font-mono text-[11px] font-medium text-muted-foreground">
          <span className={afloatCount > 0 ? 'text-primary' : ''}>{afloatCount} afloat</span>
          <span className="mx-1 opacity-50">/</span>
          <span className={sunkCount > 0 ? 'text-sunk' : ''}>{sunkCount} sunk</span>
        </span>
      </div>

      <ul className={cn('flex flex-col', compact ? 'gap-1' : 'gap-1.5')}>
        {ships.map((ship) => (
          <li
            key={ship.id}
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2',
              compact ? 'py-1' : 'py-1.5',
              ship.sunk ? 'bg-sunk/10' : 'bg-secondary/35',
            )}
          >
            <span className="flex shrink-0 items-center gap-[2px]" aria-hidden>
              {Array.from({ length: ship.length }).map((_, index) => (
                <span
                  key={index}
                  className={cn(
                    'h-2 w-2.5 rounded-[1px]',
                    ship.sunk ? 'bg-sunk/55' : 'bg-primary',
                  )}
                />
              ))}
            </span>
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-xs font-medium uppercase tracking-wider',
                ship.sunk
                  ? 'text-muted-foreground line-through decoration-sunk/80'
                  : 'text-foreground',
              )}
            >
              {ship.name}
            </span>
            <span
              className={cn(
                'shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest',
                ship.sunk
                  ? 'bg-sunk/20 text-sunk'
                  : 'bg-primary/12 text-primary',
              )}
            >
              {ship.sunk ? 'Sunk' : 'Afloat'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default FleetStatus
