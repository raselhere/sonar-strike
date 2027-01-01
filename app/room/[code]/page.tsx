import type { Metadata } from 'next'

import { GameApp } from '@/components/battleship/GameApp'

export const metadata: Metadata = {
  title: 'Join a private room — Sonar Strike',
  description:
    'You have been invited to a private Sonar Strike duel. Enter your call sign and join the room to deploy your fleet.',
}

export default async function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params
  let decoded = code
  try {
    decoded = decodeURIComponent(code)
  } catch {
    decoded = code
  }
  const roomCode = decoded.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)

  return <GameApp initialRoomCode={roomCode} />
}
