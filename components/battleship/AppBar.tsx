'use client'

import { Radar, Volume2, VolumeX, Waves } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type ThemeName = 'radar' | 'arctic'

const THEMES: Array<{ id: ThemeName; label: string; fullName: string }> = [
  { id: 'radar', label: 'Radar', fullName: 'Submarine Radar' },
  { id: 'arctic', label: 'Arctic', fullName: 'Arctic Tactical' },
]

interface AppBarProps {
  theme: ThemeName
  onThemeChange: (theme: ThemeName) => void
  muted: boolean
  onToggleMuted: () => void
  children?: ReactNode
  className?: string
}

export function AppBar({
  theme,
  onThemeChange,
  muted,
  onToggleMuted,
  children,
  className,
}: AppBarProps) {
  return (
    <header
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 py-1',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="relative flex size-9 shrink-0 items-center justify-center rounded-md border border-primary/40 bg-primary/10 text-primary">
          <Radar className="size-5" />
        </span>
        <span className="font-display text-base font-bold uppercase tracking-[0.18em] text-glow sm:text-lg">
          Sonar Strike
        </span>
      </div>

      <div className="flex items-center gap-2">
        {children}
        <div
          className="flex items-center rounded-full border border-border bg-card/80 p-0.5"
          role="group"
          aria-label="Visual theme"
        >
          {THEMES.map((item) => {
            const active = theme === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onThemeChange(item.id)}
                aria-pressed={active}
                title={item.fullName}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold uppercase tracking-wider transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.id === 'radar' ? (
                  <Radar className="size-3.5" />
                ) : (
                  <Waves className="size-3.5" />
                )}
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={onToggleMuted}
          aria-pressed={muted}
          aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          title={muted ? 'Sound off' : 'Sound on'}
          className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-card/80 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
      </div>
    </header>
  )
}

export default AppBar
