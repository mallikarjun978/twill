import { useEffect, useRef, useState } from 'react'
import type { PartyChatView, PartySeatView } from '../../lib/party'
import { PlayerIcon } from './PlayerIcon'

const EMOJIS = ['👍', '🔥', '😂', '😮', '🎉', '😢', '👏', '💯']

export function PartyChat({
  chat,
  players,
  sessionId,
  connected,
  onSend,
}: {
  chat: PartyChatView[]
  players: PartySeatView[]
  sessionId?: string
  connected: boolean
  onSend: (text: string) => void
}) {
  const [text, setText] = useState('')
  const listRef = useRef<HTMLUListElement | null>(null)

  useEffect(() => {
    const node = listRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [chat.length])

  const send = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed || !connected) return
    onSend(trimmed)
    setText('')
  }

  return (
    <section className="panel flex min-h-0 flex-col p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">Table chat</h2>
        <span className="text-[10px] text-slate-500">{chat.length > 0 ? `${chat.length} messages` : 'say hello'}</span>
      </div>

      <ul
        ref={listRef}
        className="scroll-thin mt-2 max-h-44 min-h-[76px] space-y-1.5 overflow-y-auto pr-1"
      >
        {chat.length === 0 && (
          <li className="text-[11px] text-slate-500">No messages yet — send an emoji to break the ice.</li>
        )}
        {chat.map((message) => {
          const player = players.find((entry) => entry.id === message.playerId)
          const mine = message.playerId === sessionId
          return (
            <li key={message.id} className={`flex items-start gap-1.5 ${mine ? 'flex-row-reverse text-right' : ''}`}>
              {player && <PlayerIcon icon={player.icon} color={player.color} size={20} />}
              <div className={`min-w-0 rounded-lg px-2 py-1 ${mine ? 'bg-emerald/15' : 'bg-black/30'}`}>
                <p className="text-[9px] uppercase tracking-wider text-slate-500">{message.name}</p>
                <p className="break-words text-[12px] text-slate-100">{message.text}</p>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="mt-2 grid grid-cols-8 gap-1">
        {EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className="grid aspect-square place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-base transition hover:border-white/30 active:scale-95"
            disabled={!connected}
            onClick={() => send(emoji)}
            aria-label={`Send ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      <form
        className="mt-2 flex gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          send(text)
        }}
      >
        <input
          className="field !py-1.5 text-sm"
          placeholder="Message the table…"
          maxLength={120}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Chat message"
        />
        <button type="submit" className="btn-ghost !px-3 !py-1.5 text-xs" disabled={!connected || !text.trim()}>
          Send
        </button>
      </form>
    </section>
  )
}
