export interface Emote {
  key: string
  label: string
}

export const EMOTES: readonly Emote[] = [
  { key: 'direct-hit', label: 'Direct Hit!' },
  { key: 'lucky', label: 'Lucky!' },
  { key: 'nice-shot', label: 'Nice Shot!' },
  { key: 'gg', label: 'GG' },
]

export const EMOTE_KEYS: ReadonlySet<string> = new Set(EMOTES.map((emote) => emote.key))

export function emoteLabel(key: string): string {
  return EMOTES.find((emote) => emote.key === key)?.label ?? ''
}
