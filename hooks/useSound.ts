'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { soundEngine, type SoundName } from '@/lib/battleship/sound'

const STORAGE_KEY = 'sonar-strike:sound'

export function useSound() {
  const [muted, setMutedState] = useState(false)
  const mutedRef = useRef(false)

  useEffect(() => {
    let stored: string | null = null
    try {
      stored = window.localStorage.getItem(STORAGE_KEY)
    } catch {
      stored = null
    }
    if (stored === 'off') {
      mutedRef.current = true
      setMutedState(true)
      soundEngine.setMuted(true)
    }
  }, [])

  const setMuted = useCallback((next: boolean) => {
    mutedRef.current = next
    soundEngine.setMuted(next)
    setMutedState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? 'off' : 'on')
    } catch {
      // Storage can be unavailable in private browsing; the toggle still works for the session.
    }
  }, [])

  const toggleMuted = useCallback(() => {
    setMuted(!mutedRef.current)
  }, [setMuted])

  const play = useCallback((name: SoundName) => {
    if (mutedRef.current) return
    soundEngine.play(name)
  }, [])

  return { muted, setMuted, toggleMuted, play }
}

export type UseSoundReturn = ReturnType<typeof useSound>
