'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, LogOut, WifiOff } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useLocalGame, type Seat } from '@/hooks/useLocalGame'
import { useOnlineRoom, type OnlineState } from '@/hooks/useOnlineRoom'
import { useSound } from '@/hooks/useSound'
import type { AiDifficulty } from '@/lib/battleship/ai'
import {
  coordKey,
  coordLabel,
  getFleetStatus,
  getFleetStatusFromSunk,
  getShipCells,
  getSunkShips,
  toSunkShip,
  type Coord,
  type ShotMap,
} from '@/lib/battleship/rules'

import { AppBar, type ThemeName } from './AppBar'
import { BattleView, type BattlePing } from './BattleView'
import { EmoteBar, EmoteBubble } from './EmoteBar'
import { FleetSetup } from './FleetSetup'
import { Grid, fleetToShipRenders } from './Grid'
import { Lobby } from './Lobby'
import { PrivacyCurtain } from './PrivacyCurtain'

const THEME_KEY = 'sonar-strike:theme'
const NAME_KEY = 'sonar-strike:name'

function parseShotKey(key: string): Coord {
  const [col, row] = key.split(',').map(Number)
  return { col: col ?? 0, row: row ?? 0 }
}

/**
 * Turns shot maps into sonar pings plus a readable announcement for the online battle view.
 */
function useOnlineFeedback(state: OnlineState): {
  ping: BattlePing | null
  announcement: string | null
} {
  const [feedback, setFeedback] = useState<{
    ping: BattlePing | null
    announcement: string | null
  }>({ ping: null, announcement: null })
  const prevOutgoing = useRef<ShotMap>({})
  const prevIncoming = useRef<ShotMap>({})
  const seq = useRef(0)

  useEffect(() => {
    const outgoing = state.outgoingShots
    const incoming = state.incomingShots

    if (state.stage === 'setup') {
      prevOutgoing.current = outgoing
      prevIncoming.current = incoming
      setFeedback((current) =>
        current.ping === null && current.announcement === null
          ? current
          : { ping: null, announcement: null },
      )
      return
    }

    const addedOutgoing = Object.entries(outgoing).filter(
      ([key]) => !(key in prevOutgoing.current),
    )
    const addedIncoming = Object.entries(incoming).filter(
      ([key]) => !(key in prevIncoming.current),
    )
    prevOutgoing.current = outgoing
    prevIncoming.current = incoming

    const latestOutgoing = addedOutgoing[addedOutgoing.length - 1]
    if (latestOutgoing) {
      const [key, outcome] = latestOutgoing
      const coord = parseShotKey(key)
      let text: string
      if (outcome === 'miss') {
        text = 'Splash — no contact.'
      } else if (outcome === 'hit') {
        text = 'Direct hit!'
      } else {
        const sunk = state.enemySunk.find((ship) =>
          ship.cells.some((cell) => coordKey(cell) === key),
        )
        text = sunk ? `Sunk the ${sunk.name}!` : 'Ship sunk!'
      }
      seq.current += 1
      setFeedback({
        ping: { side: 'enemy', coord, id: seq.current, outcome },
        announcement: `You fired at ${coordLabel(coord)} — ${text}`,
      })
      return
    }

    const latestIncoming = addedIncoming[addedIncoming.length - 1]
    if (latestIncoming) {
      const [key, outcome] = latestIncoming
      const coord = parseShotKey(key)
      let text: string
      if (outcome === 'miss') {
        text = 'Splash — no contact.'
      } else {
        const hitShip = state.myFleet.find((ship) =>
          getShipCells(ship).some((cell) => coordKey(cell) === key),
        )
        if (outcome === 'hit') {
          text = hitShip ? `Direct hit on your ${hitShip.name}!` : 'Your fleet was hit!'
        } else {
          text = hitShip ? `Your ${hitShip.name} was sunk!` : 'A ship was sunk!'
        }
      }
      seq.current += 1
      setFeedback({
        ping: { side: 'own', coord, id: seq.current, outcome },
        announcement: `Enemy fired at ${coordLabel(coord)} — ${text}`,
      })
    }
  }, [state.stage, state.outgoingShots, state.incomingShots, state.enemySunk, state.myFleet])

  return feedback
}

interface GameAppProps {
  initialRoomCode?: string | null
}

export function GameApp({ initialRoomCode = null }: GameAppProps) {
  const { muted, toggleMuted } = useSound()
  const local = useLocalGame()
  const online = useOnlineRoom()
  const onlineState = online.state
  const onlineFeedback = useOnlineFeedback(onlineState)

  const [theme, setTheme] = useState<ThemeName>('radar')
  const [name, setName] = useState('')
  const [difficulty, setDifficulty] = useState<AiDifficulty>('smart')
  const [salvo, setSalvo] = useState(false)
  const [localMode, setLocalMode] = useState<'ai' | 'passplay' | null>(null)

  useEffect(() => {
    const root = document.documentElement
    setTheme(root.dataset.theme === 'arctic' ? 'arctic' : 'radar')
    try {
      const storedName = window.localStorage.getItem(NAME_KEY)
      if (storedName) setName(storedName.slice(0, 18))
    } catch {
      // Storage unavailable: preferences simply are not remembered.
    }
  }, [])

  const changeTheme = useCallback((next: ThemeName) => {
    setTheme(next)
    document.documentElement.dataset.theme = next
    try {
      window.localStorage.setItem(THEME_KEY, next)
    } catch {
      // Ignore storage failures.
    }
  }, [])

  const changeName = useCallback((next: string) => {
    const trimmed = next.slice(0, 18)
    setName(trimmed)
    try {
      window.localStorage.setItem(NAME_KEY, trimmed)
    } catch {
      // Ignore storage failures.
    }
  }, [])

  const displayName = name.trim() || 'Commander'

  const startAi = () => {
    if (online.state.role !== null) online.leaveRoom()
    setLocalMode('ai')
    local.start({
      mode: 'ai',
      difficulty,
      salvo,
      names: { p1: displayName, p2: 'Enemy AI' },
    })
  }

  const startPassPlay = () => {
    if (online.state.role !== null) online.leaveRoom()
    setLocalMode('passplay')
    local.start({
      mode: 'passplay',
      difficulty: 'smart',
      salvo,
      names: { p1: name.trim() || 'Player 1', p2: 'Player 2' },
    })
  }

  const quitLocal = () => {
    local.quit()
    setLocalMode(null)
  }

  const handleCreateRoom = () => {
    void online.createRoom({ name: displayName, salvo })
  }

  const handleJoinRoom = (code: string) => {
    void online.joinRoom({ code, name: displayName })
  }

  const handleLeaveOnline = () => {
    online.leaveRoom()
  }

  const onlineInGame = onlineState.role !== null && onlineState.stage !== 'lobby'
  const localActive = localMode !== null && local.phase !== 'idle'
  const localConfig = local.config
  const localCurtain = local.state.curtain

  /* ---------- Local battle view model ---------- */

  const localView = useMemo(() => {
    const config = local.config
    const state = local.state
    if (!config || (state.phase !== 'battle' && state.phase !== 'over')) return null

    const seat = local.viewSeat
    const other: Seat = seat === 'p1' ? 'p2' : 'p1'
    const myFleet = state.fleets[seat]
    const enemyFleet = state.fleets[other]
    const incomingShots = state.shots[seat]
    const outgoingShots = state.shots[other]
    const event = state.event

    const ping: BattlePing | null = event
      ? {
          side: event.shooter === seat ? 'enemy' : 'own',
          coord: event.coord,
          id: event.id,
          outcome: event.outcome,
        }
      : null

    let announcement: string | null = null
    if (event) {
      const mine = event.shooter === seat
      const who = mine ? 'You' : config.names[other]
      const ship = event.shipName ?? 'ship'
      let impact: string
      if (event.outcome === 'miss') {
        impact = 'Splash — no contact.'
      } else if (event.outcome === 'hit') {
        impact = mine ? 'Direct hit!' : `Direct hit on your ${ship}!`
      } else {
        impact = mine ? `Sunk the ${ship}!` : `Your ${ship} was sunk!`
      }
      announcement = `${who} fired at ${coordLabel(event.coord)} — ${impact}`
    }

    const canFire =
      state.phase === 'battle' &&
      !state.winner &&
      !state.curtain &&
      (config.mode === 'ai' ? state.turn === 'p1' : state.turn === seat)

    const winner: 'me' | 'opponent' | null = state.winner
      ? state.winner === seat
        ? 'me'
        : 'opponent'
      : null

    return {
      myName: config.names[seat],
      opponentName: config.names[other],
      myFleet,
      incomingShots,
      outgoingShots,
      enemyStatus: getFleetStatus(enemyFleet, outgoingShots),
      myStatus: getFleetStatus(myFleet, incomingShots),
      enemySunk: getSunkShips(enemyFleet, outgoingShots).map(toSunkShip),
      ping,
      announcement,
      canFire,
      winner,
      shotsLeft: state.shotsLeft,
      salvo: config.salvo,
    }
  }, [local.config, local.state, local.viewSeat])

  const localResult = useMemo(() => {
    if (!localView?.winner) return undefined
    if (localView.winner === 'opponent') {
      return {
        title: 'Defeat',
        subtitle:
          localMode === 'ai'
            ? 'The enemy sank your entire fleet. Recalibrate your hunting pattern and try again.'
            : 'The opposing fleet carried the day.',
      }
    }
    return {
      title: 'Victory',
      subtitle:
        localMode === 'passplay'
          ? `${localView.myName} sends the opposing fleet to the bottom.`
          : `All five enemy ships rest on the seabed, ${localView.myName}.`,
    }
  }, [localView, localMode])

  /* ---------- Online battle view model ---------- */

  const onlineBattle = useMemo(() => {
    const s = onlineState
    if (s.role === null || (s.stage !== 'battle' && s.stage !== 'gameover')) return null
    const connected = s.connection === 'connected'
    const canFire =
      s.stage === 'battle' &&
      s.turn === 'me' &&
      !s.winner &&
      !s.pendingShot &&
      connected &&
      s.shotsLeft > 0
    return {
      myName: s.myName,
      opponentName: s.opponentName ?? 'Opponent',
      myFleet: s.myFleet,
      incomingShots: s.incomingShots,
      outgoingShots: s.outgoingShots,
      enemySunk: s.enemySunk,
      enemyFleetRevealed: s.enemyFleetRevealed,
      enemyStatus: getFleetStatusFromSunk(s.enemySunk.map((ship) => ship.id)),
      myStatus: getFleetStatus(s.myFleet, s.incomingShots),
      canFire,
      shotsLeft: s.shotsLeft,
      salvo: s.salvo,
      pending: s.pendingShot,
      winner: s.winner,
      waitingLabel:
        s.connection === 'reconnecting'
          ? 'Reconnecting…'
          : s.winner
            ? 'Battle over'
            : 'Enemy is aiming…',
      rematchLabel: s.rematchMine
        ? s.rematchTheirs
          ? 'Rematch'
          : 'Waiting for opponent…'
        : s.rematchTheirs
          ? 'Accept rematch'
          : 'Rematch',
      rematchDisabled: s.rematchMine && !s.rematchTheirs ? true : !connected,
    }
  }, [onlineState])

  const onlineResult = useMemo(() => {
    const s = onlineState
    if (!s.winner) return undefined
    if (s.winner === 'opponent') {
      return {
        title: 'Defeat',
        subtitle: `${s.opponentName ?? 'The enemy'} sank your fleet. Tighten your hunting pattern and take the rematch.`,
      }
    }
    return {
      title: 'Victory',
      subtitle: `You sent every ship in ${s.opponentName ?? "the enemy's"} fleet to the bottom.`,
    }
  }, [onlineState])

  /* ---------- Shared status banners ---------- */

  const connectionBanner = (
    <>
      {onlineState.connection === 'reconnecting' ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-xs leading-relaxed text-primary"
        >
          <LoaderCircle className="mt-0.5 size-3.5 shrink-0 animate-spin" />
          <span>
            {onlineState.role === 'host'
              ? 'Opponent connection lost — holding the room open for 60 seconds…'
              : 'Connection interrupted — trying to reconnect to the room…'}
          </span>
        </div>
      ) : null}
      {onlineState.connection === 'closed' || onlineState.connection === 'error' ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs leading-relaxed text-destructive"
        >
          <WifiOff className="mt-0.5 size-3.5 shrink-0" />
          <span>{onlineState.error ?? 'The room connection has closed.'}</span>
        </div>
      ) : null}
    </>
  )

  /* ---------- Screen content ---------- */

  let content: React.ReactNode

  if (onlineState.role !== null && onlineState.stage === 'setup') {
    const opponent = onlineState.opponentName ?? 'Your opponent'
    content = onlineState.myReady ? (
      <div className="stagger-in mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
        <section className="mx-auto w-full max-w-xl">
          <header className="mb-4">
            <p className="font-display text-[11px] font-semibold uppercase tracking-[0.32em] text-primary">
              Fleet locked
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide sm:text-3xl">
              {onlineState.myName}
            </h1>
          </header>
          <Grid
            label="Your locked fleet"
            ships={fleetToShipRenders(onlineState.myFleet, {})}
            showSweep={false}
          />
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Positions are sealed on this screen. Only shots and results leave your browser.
          </p>
        </section>

        <aside className="mx-auto flex w-full max-w-xl flex-col gap-4 lg:mx-0">
          <div className="panel rounded-xl p-5">
            <div className="flex items-center gap-3">
              <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
              <p className="font-display text-sm font-bold uppercase tracking-[0.16em] text-primary">
                Waiting for {opponent}
              </p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              The battle begins the moment both fleets are locked in. Your first-turn order is
              already set: the host fires first.
            </p>
          </div>
          {connectionBanner}
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={handleLeaveOnline}
            className="h-10 w-full font-display text-xs font-bold uppercase tracking-[0.18em]"
          >
            <LogOut className="size-4" />
            Leave room
          </Button>
        </aside>
      </div>
    ) : (
      <FleetSetup
        key={`online-${onlineState.code ?? 'room'}`}
        playerEyebrow="Fleet deployment // private room"
        playerLabel={onlineState.myName}
        readyLabel="Lock fleet & signal ready"
        exitLabel="Leave room"
        hint={`${opponent} is deploying on their own screen. Place all five ships to signal ready.`}
        notice={connectionBanner}
        onReady={(fleet) => online.readyUp(fleet)}
        onExit={handleLeaveOnline}
      />
    )
  } else if (onlineBattle) {
    content = (
      <BattleView
        myName={onlineBattle.myName}
        opponentName={onlineBattle.opponentName}
        myFleet={onlineBattle.myFleet}
        incomingShots={onlineBattle.incomingShots}
        outgoingShots={onlineBattle.outgoingShots}
        enemySunk={onlineBattle.enemySunk}
        enemyFleetRevealed={onlineBattle.enemyFleetRevealed}
        enemyStatus={onlineBattle.enemyStatus}
        myStatus={onlineBattle.myStatus}
        canFire={onlineBattle.canFire}
        shotsLeft={onlineBattle.shotsLeft}
        salvo={onlineBattle.salvo}
        pending={onlineBattle.pending}
        ping={onlineFeedback.ping}
        announcement={onlineFeedback.announcement}
        waitingLabel={onlineBattle.waitingLabel}
        statusNote={connectionBanner}
        emoteBar={
          <EmoteBar
            onSend={online.sendEmote}
            disabled={onlineState.connection !== 'connected'}
          />
        }
        emoteBubble={
          <EmoteBubble emote={onlineState.emote} prefix={onlineBattle.opponentName} />
        }
        winner={onlineBattle.winner}
        resultTitle={onlineResult?.title}
        resultSubtitle={onlineResult?.subtitle}
        onFire={online.fire}
        onRematch={online.requestRematch}
        rematchLabel={onlineBattle.rematchLabel}
        rematchDisabled={onlineBattle.rematchDisabled}
        onExit={handleLeaveOnline}
        exitLabel="Leave room"
      />
    )
  } else if (localMode && local.phase === 'setup' && localConfig) {
    const seat = local.state.setupSeat
    const isSecondSetup = localConfig.mode === 'passplay' && seat === 'p2'
    content = (
      <FleetSetup
        key={`local-setup-${seat}`}
        playerEyebrow={
          isSecondSetup ? 'Fleet deployment // player 2' : 'Fleet deployment'
        }
        playerLabel={localConfig.names[seat]}
        readyLabel={
          localConfig.mode === 'ai'
            ? 'Set sail'
            : isSecondSetup
              ? 'Lock fleet & pass device'
              : 'Lock fleet'
        }
        exitLabel="Abort mission"
        hint={
          localConfig.mode === 'ai'
            ? 'The enemy fleet is already at sea. Deploy all five ships to begin.'
            : isSecondSetup
              ? 'Player 2 deploys in private. Player 1 cannot see this screen.'
              : 'Player 1 deploys first, then hands the device over.'
        }
        onReady={(fleet) => local.submitFleet(fleet)}
        onExit={quitLocal}
      />
    )
  } else if (localMode && localView) {
    content = (
      <BattleView
        myName={localView.myName}
        opponentName={localView.opponentName}
        myFleet={localView.myFleet}
        incomingShots={localView.incomingShots}
        outgoingShots={localView.outgoingShots}
        enemySunk={localView.enemySunk}
        enemyStatus={localView.enemyStatus}
        myStatus={localView.myStatus}
        canFire={localView.canFire}
        shotsLeft={localView.shotsLeft}
        salvo={localView.salvo}
        ping={localView.ping}
        announcement={localView.announcement}
        waitingLabel={
          localMode === 'ai' && local.aiThinking ? 'Enemy is aiming…' : 'Stand by'
        }
        winner={localView.winner}
        resultTitle={localResult?.title}
        resultSubtitle={localResult?.subtitle}
        onFire={local.fire}
        onRematch={() => local.rematch()}
        rematchLabel="Rematch"
        onExit={quitLocal}
        exitLabel="Abort mission"
      />
    )
  } else {
    content = (
      <Lobby
        name={name}
        onNameChange={changeName}
        difficulty={difficulty}
        onDifficultyChange={setDifficulty}
        salvo={salvo}
        onSalvoChange={setSalvo}
        onStartAi={startAi}
        onStartPassPlay={startPassPlay}
        online={onlineState}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onCancelOnline={handleLeaveOnline}
        initialRoomCode={initialRoomCode}
      />
    )
  }

  /* ---------- Local privacy curtain ---------- */

  const curtainSeat = localCurtain?.nextSeat
  const curtainName =
    curtainSeat && localConfig ? localConfig.names[curtainSeat] : 'the next commander'
  const curtainDescription = localCurtain
    ? localCurtain.kind === 'setup'
      ? `${localConfig?.names[local.state.setupSeat] ?? 'Player 1'}'s fleet is sealed. Hand the device over so ${curtainName} can deploy in private.`
      : `Fleet positions are hidden again. Hand the device to ${curtainName} and tap when it is in the right hands.`
    : undefined

  return (
    <main className="app-backdrop relative min-h-dvh">
      <div className="mx-auto w-full max-w-6xl px-3 pb-16 pt-4 sm:px-6 lg:px-8">
        <AppBar
          theme={theme}
          onThemeChange={changeTheme}
          muted={muted}
          onToggleMuted={toggleMuted}
        >
          {onlineInGame && onlineState.code ? (
            <span className="rounded-full border border-border bg-card/80 px-2.5 py-1 font-display text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
              Room {onlineState.code}
            </span>
          ) : null}
          {onlineInGame ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLeaveOnline}
              className="h-8 px-2.5 text-xs"
            >
              <LogOut className="size-3.5" />
              Leave
            </Button>
          ) : localActive ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={quitLocal}
              className="h-8 px-2.5 text-xs"
            >
              <LogOut className="size-3.5" />
              Abort
            </Button>
          ) : null}
        </AppBar>

        {content}
      </div>

      <PrivacyCurtain
        open={Boolean(localCurtain)}
        eyebrow={localCurtain?.kind === 'setup' ? 'Fleet handoff' : 'Turn handoff'}
        title={`Pass to ${curtainName}`}
        description={curtainDescription}
        actionLabel={
          localCurtain?.kind === 'setup' ? 'Reveal deployment grid' : 'Tap to reveal'
        }
        onReveal={local.reveal}
      />
    </main>
  )
}

export default GameApp
