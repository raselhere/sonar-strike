'use client'

import { MessageSquare } from 'lucide-react'

import { EMOTES, emoteLabel } from '@/lib/battleship/emotes'
import { cn } from '@/lib/utils'

interface EmoteBarProps {
  onSend: (key: string) => void
  disabled?: boolean
  className?: string
}

export function EmoteBar({ onSend, disabled = false, className }: EmoteBarProps) {
  return (
    <div className={cn('panel rounded-xl p-4', className)}>
      <h3 className="mb-2.5 inline-flex items-center gap-2 font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
        <MessageSquare className="size-3.5" />
        Quick comms
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {EMOTES.map((emote) => (
          <button
            key={emote.key}
            type="button"
            onClick={() => onSend(emote.key)}
            disabled={disabled}
            className="rounded-full border border-border bg-secondary/45 px-3 py-1.5 text-xs font-medium text-secondary-foreground transition-colors hover:border-primary/60 hover:bg-primary/10 hover:text-primary disabled:pointer-events-none disabled:opacity-40"
          >
            {emote.label}
          </button>
        ))}
      </div>
    </div>
  )
}

interface EmoteBubbleProps {
  emote: { key: string; from: 'me' | 'opponent'; id: number } | null
  prefix: string
  className?: string
}

export function EmoteBubble({ emote, prefix, className }: EmoteBubbleProps) {
  if (!emote) return null
  return (
    <span
      key={emote.id}
      role="status"
      className={cn(
        'animate-bubble pointer-events-none inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/40 bg-card px-3 py-1 text-xs font-semibold text-primary shadow-[0_0_18px_-6px_var(--glow-primary)]',
        className,
      )}
    >
      <span className="text-muted-foreground">{emote.from === 'me' ? 'You' : prefix}:</span>
      <span className="truncate">{emoteLabel(emote.key)}</span>
    </span>
  )
}

export default EmoteBar
