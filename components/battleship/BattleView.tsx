'use client'

import { useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { Crosshair, Hourglass, RotateCcw, Skull, Trophy } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  coordKey,
  coordLabel,
  countSurvivingShips,
  type Coord,
  type FleetShipStatus,
  type PlacedShip,
  type ShotMap,
  type ShotOutcome,
  type SunkShip,
} from '@/lib/battleship/rules'
import { cn } from '@/lib/utils'

import { FleetStatus } from './FleetStatus'
import {
  Grid,
  fleetToShipRenders,
  sunkShipsToRenders,
  type ShipRender,
} from './Grid'

export interface BattlePing {
  side: 'enemy' | 'own'
  coord: Coord
  id: number
  outcome: ShotOutcome
}

interface BattleViewProps {
  myName: string
  opponentName: string
  myFleet: PlacedShip[]
  incomingShots: ShotMap
  outgoingShots: ShotMap
  enemySunk: SunkShip[]
  enemyFleetRevealed?: PlacedShip[] | null
  enemyStatus: FleetShipStatus[]
  myStatus: FleetShipStatus[]
  canFire: boolean
  shotsLeft: number
  salvo: boolean
  pending?: Coord | null
  ping?: BattlePing | null
  announcement?: string | null
  waitingLabel: string
  statusNote?: ReactNode
  emoteBar?: ReactNode
  emoteBubble?: ReactNode
  winner: 'me' | 'opponent' | null
  resultTitle?: string
  resultSubtitle?: string
  onFire: (coord: Coord) => void
  onRematch?: () => void
  rematchLabel?: string
  rematchDisabled?: boolean
  onExit: () => void
  exitLabel: string
}

function BoardHeading({
  eyebrow,
  title,
  subtitle,
  badge,
  active = false,
}: {
  eyebrow: string
  title: string
  subtitle: string
  badge?: string
  active?: boolean
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="font-display text-[10px] font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          {eyebrow}
        </p>
        <h2 className="mt-0.5 truncate font-display text-lg font-bold uppercase tracking-wide">
          {title}
        </h2>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {badge ? (
        <span
          className={cn(
            'shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest',
            active
              ? 'border-primary/50 bg-primary/10 text-primary'
              : 'border-border bg-secondary/40 text-muted-foreground',
          )}
        >
          {badge}
        </span>
      ) : null}
    </div>
  )
}

export function BattleView({
  myName,
  opponentName,
  myFleet,
  incomingShots,
  outgoingShots,
  enemySunk,
  enemyFleetRevealed = null,
  enemyStatus,
  myStatus,
  canFire,
  shotsLeft,
  salvo,
  pending = null,
  ping = null,
  announcement = null,
  waitingLabel,
  statusNote,
  emoteBar,
  emoteBubble,
  winner,
  resultTitle,
  resultSubtitle,
  onFire,
  onRematch,
  rematchLabel,
  rematchDisabled = false,
  onExit,
  exitLabel,
}: BattleViewProps) {
  const shakeRef = useRef<HTMLDivElement>(null)

  const myShips = useMemo(
    () => fleetToShipRenders(myFleet, incomingShots),
    [myFleet, incomingShots],
  )

  const enemyShips = useMemo<ShipRender[]>(() => {
    if (enemyFleetRevealed && enemyFleetRevealed.length > 0) {
      return fleetToShipRenders(enemyFleetRevealed, outgoingShots)
    }
    return sunkShipsToRenders(enemySunk)
  }, [enemyFleetRevealed, enemySunk, outgoingShots])

  const pingId = ping?.id ?? null
  const pingOutcome = ping?.outcome ?? null

  useEffect(() => {
    if (!pingId || !pingOutcome || pingOutcome === 'miss') return
    const node = shakeRef.current
    if (!node || typeof node.animate !== 'function') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const strength = pingOutcome === 'sunk' ? 7 : 4
    try {
      node.animate(
        [
          { transform: 'translate(0px, 0px)' },
          { transform: `translate(${-strength}px, ${strength * 0.5}px)` },
          { transform: `translate(${strength}px, ${-strength * 0.5}px)` },
          { transform: `translate(${-strength * 0.6}px, ${-strength * 0.3}px)` },
          { transform: `translate(${strength * 0.4}px, ${strength * 0.2}px)` },
          { transform: 'translate(0px, 0px)' },
        ],
        { duration: 440, easing: 'ease-out' },
      )
    } catch {
      // Web Animations unavailable — the burst marker still shows the hit.
    }
  }, [pingId, pingOutcome])

  const stats = useMemo(() => {
    const outcomes = Object.values(outgoingShots)
    const shots = outcomes.length
    const hits = outcomes.filter((outcome) => outcome === 'hit' || outcome === 'sunk').length
    return {
      shots,
      hits,
      accuracy: shots > 0 ? Math.round((hits / shots) * 100) : 0,
    }
  }, [outgoingShots])

  const salvoTotal = salvo
    ? Math.max(shotsLeft, countSurvivingShips(myFleet, incomingShots))
    : 1

  const isWin = winner === 'me'

  return (
    <>
      <div ref={shakeRef} className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8">
        <section className="grid gap-7 sm:grid-cols-2 sm:gap-6" aria-label="Battle boards">
          <div className="mx-auto w-full max-w-xl">
            <BoardHeading
              eyebrow="Target grid"
              title="Enemy Waters"
              subtitle={opponentName}
              badge={canFire ? 'Open fire' : waitingLabel}
              active={canFire}
            />
            <Grid
              label={`Enemy waters for ${opponentName}`}
              shots={outgoingShots}
              ships={enemyShips}
              interactive={canFire}
              pending={pending}
              ping={ping && ping.side === 'enemy' ? ping : null}
              onCellClick={onFire}
              showSweep={canFire}
              cellLabel={(coord) => {
                const outcome = outgoingShots[coordKey(coord)]
                const label = coordLabel(coord)
                if (outcome) return `${label}, ${outcome === 'miss' ? 'miss' : 'hit'}`
                return `Fire at ${label}`
              }}
            />
          </div>

          <div className="mx-auto w-full max-w-xl">
            <BoardHeading
              eyebrow="Fleet status"
              title="Your Fleet"
              subtitle={myName}
              badge={canFire ? 'Standing by' : 'Under guard'}
            />
            <Grid
              label={`Your fleet, ${myName}`}
              shots={incomingShots}
              ships={myShips}
              ping={ping && ping.side === 'own' ? ping : null}
              showSweep={false}
            />
          </div>
        </section>

        <aside className="mx-auto flex w-full max-w-xl flex-col gap-4 lg:mx-0">
          {statusNote}

          <section className="panel relative overflow-hidden rounded-xl p-4" aria-label="Turn status">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
                Command status
              </span>
              <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                {salvo ? 'Salvo rules' : 'Classic rules'}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <span
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-lg border transition-colors',
                  canFire
                    ? 'border-primary/50 bg-primary/10 text-primary shadow-[0_0_22px_-8px_var(--glow-primary)]'
                    : 'border-border bg-secondary/40 text-muted-foreground',
                )}
              >
                {canFire ? <Crosshair className="size-5" /> : <Hourglass className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'truncate font-display text-xl font-bold uppercase tracking-wide',
                    canFire ? 'text-glow text-primary' : 'text-muted-foreground',
                  )}
                >
                  {canFire ? (salvo && shotsLeft > 1 ? 'Open fire' : 'Your turn') : waitingLabel}
                </p>
                {salvo && canFire ? (
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      Shots left
                    </span>
                    <span
                      className="flex items-center gap-1"
                      aria-label={`${shotsLeft} of ${salvoTotal} shots left`}
                    >
                      {Array.from({ length: salvoTotal }).map((_, index) => (
                        <span
                          key={index}
                          className={cn(
                            'h-2 w-2 rounded-full',
                            index < shotsLeft ? 'bg-primary' : 'bg-border',
                          )}
                        />
                      ))}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {announcement ? (
              <p
                role="status"
                aria-live="polite"
                className="mt-3 border-t border-border/60 pt-3 text-xs leading-relaxed text-muted-foreground"
              >
                <span className="font-medium text-foreground">{announcement}</span>
              </p>
            ) : null}

            {emoteBubble ? <div className="mt-2.5 min-h-6">{emoteBubble}</div> : null}
          </section>

          <FleetStatus title="Enemy fleet" ships={enemyStatus} />
          <FleetStatus title="Your fleet" ships={myStatus} compact />
          {emoteBar}
        </aside>
      </div>

      {winner ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="result-title"
          className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-background/85 p-4 backdrop-blur-sm"
        >
          <div className="stagger-in w-full max-w-md">
            <div className="panel relative overflow-hidden rounded-2xl p-6 text-center shadow-[0_24px_80px_-30px_var(--glow-primary)] sm:p-8">
              <span
                className={cn(
                  'mx-auto flex size-16 items-center justify-center rounded-full border',
                  isWin
                    ? 'border-primary/50 bg-primary/10 text-primary shadow-[0_0_40px_-8px_var(--glow-primary)]'
                    : 'border-destructive/50 bg-destructive/10 text-destructive',
                )}
              >
                {isWin ? <Trophy className="size-8" /> : <Skull className="size-8" />}
              </span>

              <p className="mt-5 font-display text-[11px] font-semibold uppercase tracking-[0.4em] text-muted-foreground">
                Battle report
              </p>
              <h2
                id="result-title"
                className={cn(
                  'mt-2 font-display text-4xl font-bold uppercase tracking-wide sm:text-5xl',
                  isWin ? 'text-glow text-primary' : 'text-foreground',
                )}
              >
                {resultTitle ?? (isWin ? 'Victory' : 'Defeat')}
              </h2>
              {resultSubtitle ? (
                <p className="mt-3 text-pretty text-sm leading-relaxed text-muted-foreground">
                  {resultSubtitle}
                </p>
              ) : null}

              <dl className="mt-6 grid grid-cols-3 gap-2">
                {[
                  { label: 'Shots', value: stats.shots },
                  { label: 'Hits', value: stats.hits },
                  { label: 'Accuracy', value: `${stats.accuracy}%` },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-border bg-secondary/35 px-2 py-2.5"
                  >
                    <dt className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      {item.label}
                    </dt>
                    <dd className="mt-1 font-display text-xl font-bold text-foreground">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-6 flex flex-col gap-2">
                {onRematch ? (
                  <Button
                    type="button"
                    size="lg"
                    autoFocus
                    onClick={onRematch}
                    disabled={rematchDisabled}
                    className="h-11 w-full rounded-lg font-display text-sm font-bold uppercase tracking-[0.18em]"
                  >
                    <RotateCcw className="size-4" />
                    {rematchLabel ?? 'Rematch'}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  onClick={onExit}
                  className="h-11 w-full rounded-lg font-display text-sm font-bold uppercase tracking-[0.18em]"
                >
                  {exitLabel}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

export default BattleView
