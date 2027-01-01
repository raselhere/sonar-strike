'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Bot,
  Check,
  Copy,
  Crosshair,
  Link2,
  LoaderCircle,
  MonitorSmartphone,
  Radio,
  Users,
  Zap,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { normalizeRoomCode, type OnlineState } from '@/hooks/useOnlineRoom'
import type { AiDifficulty } from '@/lib/battleship/ai'
import { cn } from '@/lib/utils'

interface LobbyProps {
  name: string
  onNameChange: (name: string) => void
  difficulty: AiDifficulty
  onDifficultyChange: (difficulty: AiDifficulty) => void
  salvo: boolean
  onSalvoChange: (salvo: boolean) => void
  onStartAi: () => void
  onStartPassPlay: () => void
  online: OnlineState
  onCreateRoom: () => void
  onJoinRoom: (code: string) => void
  onCancelOnline: () => void
  initialRoomCode?: string | null
}

const STEPS = [
  {
    index: '01',
    title: 'Deploy',
    text: 'Lay out five hulls on your 10x10 sector. Rotate, randomize or hand-place them.',
  },
  {
    index: '02',
    title: 'Call the grid',
    text: 'Fire at coordinates from A1 to J10. Every splash and hit is marked on your scope.',
  },
  {
    index: '03',
    title: 'Sink the fleet',
    text: 'Finish off every enemy ship before yours goes under. Salvo rules add extra shots.',
  },
]

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

function RadarEmblem({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'relative aspect-square shrink-0 overflow-hidden rounded-full border border-grid-strong bg-ocean shadow-[0_0_50px_-18px_var(--glow-primary)]',
        className,
      )}
    >
      <div className="radar-sweep motion-safe:animate-sweep absolute inset-0" />
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        <g fill="none" stroke="var(--grid-line-strong)" strokeWidth="0.7">
          <circle cx="50" cy="50" r="16" />
          <circle cx="50" cy="50" r="30" />
          <circle cx="50" cy="50" r="44" />
          <line x1="50" y1="4" x2="50" y2="96" />
          <line x1="4" y1="50" x2="96" y2="50" />
        </g>
        <circle cx="50" cy="50" r="2.8" fill="var(--primary)" />
        <circle cx="64" cy="36" r="2.4" fill="var(--hit)" className="motion-safe:animate-blink" />
        <circle cx="33" cy="62" r="2" fill="var(--hit)" />
        <circle cx="69" cy="66" r="1.5" fill="var(--miss)" />
        <circle cx="31" cy="31" r="1.5" fill="var(--miss)" />
      </svg>
      <div className="scope-vignette pointer-events-none absolute inset-0" />
    </div>
  )
}

function ModeSection({
  icon,
  title,
  tagline,
  children,
}: {
  icon: ReactNode
  title: string
  tagline: string
  children: ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-card/85 p-4 transition-colors hover:border-primary/45 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-semibold uppercase tracking-[0.14em]">
            {title}
          </h2>
          <p className="mt-1 text-pretty text-[13px] leading-relaxed text-muted-foreground">
            {tagline}
          </p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  )
}

export function Lobby({
  name,
  onNameChange,
  difficulty,
  onDifficultyChange,
  salvo,
  onSalvoChange,
  onStartAi,
  onStartPassPlay,
  online,
  onCreateRoom,
  onJoinRoom,
  onCancelOnline,
  initialRoomCode,
}: LobbyProps) {
  const invited = Boolean(initialRoomCode)
  const [joinCode, setJoinCode] = useState(() => normalizeRoomCode(initialRoomCode ?? ''))
  const [origin, setOrigin] = useState('')
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const hosting =
    online.role === 'host' &&
    (online.connection === 'hosting' || online.connection === 'waiting')
  const connecting = online.role === 'client' && online.connection === 'connecting'
  const onlineError = online.connection === 'error' ? online.error : null
  const inviteLink = online.code && origin ? `${origin}/room/${online.code}` : ''

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!online.code) return
    const value = kind === 'code' ? online.code : inviteLink
    if (!value) return
    const ok = await copyText(value)
    if (!ok) return
    setCopied(kind)
    window.setTimeout(() => setCopied((current) => (current === kind ? null : current)), 1800)
  }

  const handleJoinSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (joinCode.length !== 6) return
    onJoinRoom(joinCode)
  }

  return (
    <>
    <div className="stagger-in mt-8 grid gap-10 pb-2 lg:mt-12 lg:grid-cols-[1.02fr_minmax(0,0.98fr)] lg:gap-14">
      <section className="flex min-w-0 flex-col">
        <div className="flex items-center gap-5 sm:gap-7">
          <RadarEmblem className="w-24 sm:w-32 lg:w-40" />
          <div className="min-w-0">
            <p className="font-display text-[10px] font-semibold uppercase tracking-[0.34em] text-primary sm:text-[11px]">
              Sonar array // sector 10x10
            </p>
            <h1 className="mt-2 font-display text-[2.7rem] font-bold uppercase leading-[0.86] tracking-tight sm:text-6xl lg:text-7xl">
              <span className="text-glow block text-primary">Sonar</span>
              <span className="block text-transparent [-webkit-text-stroke:1.5px_var(--primary)]">
                Strike
              </span>
            </h1>
          </div>
        </div>

        <p className="mt-6 max-w-lg text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base">
          Command a fleet on a glowing radar scope. Read the grid, call your coordinates and sink
          all five enemy hulls before they find yours.
        </p>

        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          <li className="inline-flex items-center gap-2">
            <Users className="size-3.5 text-primary" />
            No sign-up
          </li>
          <li className="inline-flex items-center gap-2">
            <Zap className="size-3.5 text-primary" />
            Instant rooms
          </li>
          <li className="inline-flex items-center gap-2">
            <Bot className="size-3.5 text-primary" />
            Hunt-and-target AI
          </li>
        </ul>
      </section>

      <section className="flex min-w-0 flex-col gap-4" aria-label="Choose a game mode">
        <div className="panel rounded-xl p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="commander-name"
                className="mb-1.5 block font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-muted-foreground"
              >
                Commander
              </label>
              <input
                id="commander-name"
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
                maxLength={18}
                placeholder="Your call sign"
                autoComplete="off"
                spellCheck={false}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none"
              />
            </div>
            <div className="sm:w-56">
              <span
                id="rules-label"
                className="mb-1.5 block font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-muted-foreground"
              >
                Ruleset
              </span>
              <div
                role="group"
                aria-labelledby="rules-label"
                className="grid grid-cols-2 gap-1 rounded-md border border-border bg-secondary/40 p-1"
              >
                <button
                  type="button"
                  aria-pressed={!salvo}
                  onClick={() => onSalvoChange(false)}
                  className={cn(
                    'h-8 rounded-sm text-xs font-semibold uppercase tracking-wider transition-colors',
                    !salvo
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Classic
                </button>
                <button
                  type="button"
                  aria-pressed={salvo}
                  onClick={() => onSalvoChange(true)}
                  className={cn(
                    'h-8 rounded-sm text-xs font-semibold uppercase tracking-wider transition-colors',
                    salvo
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Salvo
                </button>
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {salvo
              ? 'Salvo — each turn you fire one shot for every ship you still have afloat.'
              : 'Classic — one shot per turn. Mark the grid, close the net, sink the fleet.'}
          </p>
        </div>

        <ModeSection
          icon={<Bot className="size-5" />}
          title="Solo Ops"
          tagline="Face the gunnery computer. Easy fires blind; Smart hunts until it hits, then closes in."
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="AI difficulty"
              className="grid flex-1 grid-cols-2 gap-1 rounded-md border border-border bg-secondary/40 p-1"
            >
              {(['easy', 'smart'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={difficulty === level}
                  onClick={() => onDifficultyChange(level)}
                  className={cn(
                    'h-8 rounded-sm px-1 text-xs font-semibold uppercase tracking-wider transition-colors',
                    difficulty === level
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {level === 'easy' ? 'Easy · Random' : 'Smart · Hunt'}
                </button>
              ))}
            </div>
            <Button
              type="button"
              size="lg"
              onClick={onStartAi}
              className="h-10 shrink-0 px-4 font-display text-xs font-bold uppercase tracking-[0.18em]"
            >
              <Crosshair className="size-4" />
              Deploy fleet
            </Button>
          </div>
        </ModeSection>

        <ModeSection
          icon={<Users className="size-5" />}
          title="Pass & Play"
          tagline="Two commanders, one device. A privacy curtain hides each fleet between turns."
        >
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={onStartPassPlay}
            className="h-10 w-full px-4 font-display text-xs font-bold uppercase tracking-[0.18em]"
          >
            <MonitorSmartphone className="size-4" />
            Start local duel
          </Button>
        </ModeSection>

        <ModeSection
          icon={<Radio className="size-5" />}
          title="Private Room"
          tagline="Instant 1v1 with a six-character code. Fleets never leave their own screen — only shots and results travel."
        >
          {onlineError ? (
            <p
              role="alert"
              className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive"
            >
              {onlineError}
            </p>
          ) : null}

          {hosting ? (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.25em] text-primary">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-70" />
                    <span className="relative inline-flex size-2 rounded-full bg-primary" />
                  </span>
                  {online.connection === 'hosting' ? 'Reserving room' : 'Waiting for opponent'}
                </span>
                <button
                  type="button"
                  onClick={onCancelOnline}
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-destructive"
                >
                  Cancel
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <span
                  aria-label={`Room code ${online.code ? online.code.split('').join(' ') : 'loading'}`}
                  className="text-glow font-display text-4xl font-bold tracking-[0.3em] text-foreground"
                >
                  {online.code ?? '······'}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => handleCopy('code')}
                  className="h-9 shrink-0 px-3 text-xs"
                >
                  {copied === 'code' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied === 'code' ? 'Copied' : 'Copy code'}
                </Button>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <input
                  readOnly
                  value={inviteLink}
                  onFocus={(event) => event.currentTarget.select()}
                  aria-label="Invite link"
                  placeholder="Preparing invite link…"
                  className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background/70 px-2.5 font-mono text-[11px] text-muted-foreground focus:border-primary focus:outline-none"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleCopy('link')}
                  className="h-9 shrink-0 px-3 text-xs"
                >
                  {copied === 'link' ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
                  {copied === 'link' ? 'Copied' : 'Copy link'}
                </Button>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Send the link or read out the code. The battle starts the moment your opponent
                joins.
              </p>
            </div>
          ) : connecting ? (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/30 p-4">
              <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
              <p className="flex-1 text-sm text-muted-foreground">
                Dialling room{' '}
                <span className="font-semibold text-foreground">{online.code}</span>…
              </p>
              <button
                type="button"
                onClick={onCancelOnline}
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-destructive"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <Button
                type="button"
                size="lg"
                onClick={onCreateRoom}
                className="h-10 w-full px-4 font-display text-xs font-bold uppercase tracking-[0.18em]"
              >
                <Radio className="size-4" />
                Create room
              </Button>

              <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                or join with a code
                <span className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <input
                  value={joinCode}
                  onChange={(event) => setJoinCode(normalizeRoomCode(event.target.value))}
                  placeholder="ROOM CODE"
                  aria-label="Room code"
                  maxLength={6}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  className={cn(
                    'h-10 min-w-0 flex-1 rounded-md border bg-background px-3 font-display text-sm font-bold uppercase tracking-[0.32em] text-foreground placeholder:text-xs placeholder:tracking-[0.2em] placeholder:text-muted-foreground/60 focus:outline-none',
                    invited ? 'border-primary' : 'border-input focus:border-primary',
                  )}
                />
                <Button
                  type="submit"
                  size="lg"
                  variant={invited ? 'default' : 'secondary'}
                  disabled={joinCode.length !== 6}
                  className="h-10 shrink-0 px-4 font-display text-xs font-bold uppercase tracking-[0.18em]"
                >
                  Join
                </Button>
              </form>

              {invited ? (
                <p className="text-xs text-primary">
                  Invite detected — check your call sign above, then join the room.
                </p>
              ) : null}
            </div>
          )}
        </ModeSection>
      </section>
    </div>

    <ol className="stagger-in mt-12 grid gap-5 border-t border-border/60 pt-6 sm:grid-cols-3">
      {STEPS.map((step) => (
        <li key={step.index} className="flex gap-3">
          <span className="font-display text-sm font-bold text-primary/80">{step.index}</span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold uppercase tracking-[0.14em]">
              {step.title}
            </h3>
            <p className="mt-1 text-pretty text-xs leading-relaxed text-muted-foreground">
              {step.text}
            </p>
          </div>
        </li>
      ))}
    </ol>
    </>
  )
}

export default Lobby
