'use client'

import { useState } from 'react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import type { ExhibitWork } from '@/lib/exhibit'
import { useT } from '@/lib/i18n-client'
import { cn } from '@/lib/utils'

export const HEART = 'M12 20.5 4 12.6a5 5 0 0 1 7.1-7.1l.9.9.9-.9A5 5 0 0 1 20 12.6z'
// Which way each little heart flies off a fresh like.
const FLY = [-64, -30, 0, 30, 64]

// The heart answers at once and takes the server's count when it comes; a refused like is put back.
export function LikeButton({ work, onChange, className }: { work: ExhibitWork; onChange: (id: string, likes: number, liked: boolean) => void; className?: string }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [beat, setBeat] = useState(false)
  const [burst, setBurst] = useState(0) // counts the likes given here: each one sends up its own hearts
  const [err, setErr] = useState('')

  async function toggle() {
    if (busy) return
    const { id, likes, liked } = work
    setBusy(true)
    setErr('')
    setBeat(!liked)
    if (!liked) setBurst((n) => n + 1)
    onChange(id, likes + (liked ? -1 : 1), !liked)
    try {
      const r = await api<{ likes: number; liked: boolean }>(`/exhibit/works/${id}/like`, { method: liked ? 'DELETE' : 'PUT' })
      onChange(id, r.likes, r.liked)
    } catch (e) {
      onChange(id, likes, liked)
      setErr(errorText(e, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('relative shrink-0', className)}>
      <button type="button" onClick={() => void toggle()} aria-pressed={work.liked}
        aria-label={t(`Нравится: ${work.model}. Лайков: ${work.likes}`, `Like ${work.model}. Likes: ${work.likes}`)}
        className="flex h-13 min-w-20 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-ny-paper px-5 text-[20px] font-bold text-ny-ink tabular-nums shadow-lg shadow-ny-ink/15 transition-transform hover:-translate-y-0.5 active:scale-95">
        <svg viewBox="0 0 24 24" aria-hidden onAnimationEnd={() => setBeat(false)}
          className={cn('size-6 overflow-visible stroke-ny-red transition-colors', work.liked ? 'fill-ny-red' : 'fill-transparent', beat && 'ny-beat')}
          strokeWidth="2.2" strokeLinejoin="round">
          <path d={HEART} />
        </svg>
        {t.num(work.likes)}
      </button>
      {burst > 0 && (
        <span key={burst} aria-hidden className="pointer-events-none absolute top-3 left-8 size-0">
          {FLY.map((a, i) => (
            <svg key={a} viewBox="0 0 24 24" className="ny-fly absolute -top-2.5 -left-2.5 size-5 fill-ny-red stroke-ny-paper" strokeWidth="2" strokeLinejoin="round"
              style={{ '--a': `${a}deg`, animationDelay: `${i * 35}ms` } as React.CSSProperties}><path d={HEART} /></svg>
          ))}
        </span>
      )}
      {err && <p role="alert" className="absolute top-full right-0 z-10 mt-2 w-56 rounded-lg bg-ny-paper p-3 text-[15px] leading-snug text-ny-ink">{err}</p>}
    </div>
  )
}
