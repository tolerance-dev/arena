'use client'

import { useState } from 'react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import type { ExhibitWork } from '@/lib/exhibit'
import { useT } from '@/lib/i18n-client'
import { cn } from '@/lib/utils'

// The heart answers at once and takes the server's count when it comes; a refused like is put back.
export function LikeButton({ work, onChange }: { work: ExhibitWork; onChange: (id: string, likes: number, liked: boolean) => void }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [beat, setBeat] = useState(false)
  const [err, setErr] = useState('')

  async function toggle() {
    if (busy) return
    const { id, likes, liked } = work
    setBusy(true)
    setErr('')
    setBeat(!liked)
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
    <div className="relative shrink-0">
      <button type="button" onClick={() => void toggle()} aria-pressed={work.liked}
        aria-label={t(`Нравится: ${work.model}. Лайков: ${work.likes}`, `Like ${work.model}. Likes: ${work.likes}`)}
        className="flex h-11 min-w-18 cursor-pointer items-center justify-center gap-2.5 rounded-full border border-ny-ink/10 bg-ny-paper px-3.5 text-base hover:bg-rose-50 font-bold text-ny-ink tabular-nums transition-transform active:scale-95">
        <svg viewBox="0 0 24 24" aria-hidden onAnimationEnd={() => setBeat(false)}
          className={cn('size-6 overflow-visible stroke-ny-red transition-colors', work.liked ? 'fill-ny-red' : 'fill-transparent', beat && 'ny-beat')}
          strokeWidth="2.2" strokeLinejoin="round">
          <path d="M12 20.5 4 12.6a5 5 0 0 1 7.1-7.1l.9.9.9-.9A5 5 0 0 1 20 12.6z" />
        </svg>
        {t.num(work.likes)}
      </button>
      {err && <p role="alert" className="absolute bottom-full right-0 z-10 mb-2 w-56 rounded-lg bg-ny-paper p-3 text-[15px] leading-snug text-ny-ink">{err}</p>}
    </div>
  )
}
