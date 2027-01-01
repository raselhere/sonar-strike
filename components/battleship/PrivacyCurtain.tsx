'use client'

import { Eye, Lock } from 'lucide-react'

import { Button } from '@/components/ui/button'

interface PrivacyCurtainProps {
  open: boolean
  eyebrow?: string
  title: string
  description?: string
  actionLabel: string
  onReveal: () => void
}

export function PrivacyCurtain({
  open,
  eyebrow = 'Handoff',
  title,
  description,
  actionLabel,
  onReveal,
}: PrivacyCurtainProps) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-curtain-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-background p-6"
    >
      <div className="app-backdrop pointer-events-none absolute inset-0 opacity-90" aria-hidden />

      <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
        {[0, 1, 2].map((ring) => (
          <span
            key={ring}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/20"
            style={{
              width: `${(ring + 1) * 230}px`,
              height: `${(ring + 1) * 230}px`,
            }}
          />
        ))}
        <span className="radar-only absolute left-1/2 top-1/2 size-[640px] -translate-x-1/2 -translate-y-1/2">
          <span className="radar-sweep motion-safe:animate-sweep absolute inset-0 block opacity-50" />
        </span>
      </div>

      <div className="stagger-in relative flex w-full max-w-md flex-col items-center text-center">
        <span className="flex size-16 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-primary shadow-[0_0_36px_-6px_var(--glow-primary)]">
          <Lock className="size-7" />
        </span>
        <p className="mt-6 font-display text-[11px] font-semibold uppercase tracking-[0.4em] text-primary">
          {eyebrow}
        </p>
        <h2
          id="privacy-curtain-title"
          className="text-glow mt-3 text-balance font-display text-3xl font-bold uppercase leading-tight tracking-wide sm:text-4xl"
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-3 max-w-sm text-pretty text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
        <Button
          type="button"
          size="lg"
          autoFocus
          onClick={onReveal}
          className="mt-8 h-12 w-full max-w-xs rounded-lg font-display text-sm font-bold uppercase tracking-[0.2em]"
        >
          <Eye data-icon="inline-start" className="size-4" />
          {actionLabel}
        </Button>
      </div>
    </div>
  )
}

export default PrivacyCurtain
