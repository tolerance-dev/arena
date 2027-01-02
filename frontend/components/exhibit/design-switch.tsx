'use client'

import { useLayoutEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useT } from '@/lib/i18n-client'
import { cn } from '@/lib/utils'

const ROOT = '/new_year_2027'

// The same exhibition in three designs, a click apart. The visitor stays at the same spot of the same hall, so the
// designs can be compared place by place.
export function DesignSwitch() {
  const t = useT()
  const pathname = usePathname()
  const spot = useRef<{ hall: string; part: number } | 'top' | null>(null)

  function remember() {
    const middle = window.innerHeight / 2
    spot.current = 'top'
    for (const hall of ['dog', 'film', 'duck']) {
      const r = document.getElementById(hall)?.getBoundingClientRect()
      if (r && r.top <= middle) spot.current = { hall, part: Math.min((middle - r.top) / r.height, 1) }
    }
  }

  useLayoutEffect(() => {
    const s = spot.current
    spot.current = null
    if (!s) return
    const r = s === 'top' ? null : document.getElementById(s.hall)?.getBoundingClientRect()
    const top = s === 'top' || !r ? 0 : window.scrollY + r.top + r.height * s.part - window.innerHeight / 2
    window.scrollTo({ top, behavior: 'instant' })
  }, [pathname])

  const designs = [
    { href: ROOT, label: t('Оригинал', 'Original') },
    { href: `${ROOT}/astra`, label: 'Astra' },
    { href: `${ROOT}/fable`, label: 'Fable' },
  ]
  return (
    <nav aria-label={t('Дизайн выставки', 'Exhibition design')} className="sticky top-0 z-30 flex h-13 items-center justify-center gap-1 bg-ny-ink px-3 text-ny-cream">
      <span aria-hidden className="mr-2 text-[15px] font-medium text-ny-cream/70 max-sm:hidden">{t('Дизайн', 'Design')}</span>
      {designs.map(({ href, label }) => (
        <Link key={href} href={href} scroll={false} onClick={remember} aria-current={pathname === href ? 'page' : undefined}
          className={cn('flex h-10 items-center rounded-full px-4 text-[15px] font-semibold outline-offset-2 transition-colors focus-visible:outline-ny-cream sm:px-5',
            pathname === href ? 'bg-ny-mandarin text-ny-ink' : 'hover:bg-ny-cream/15')}>
          {label}
        </Link>
      ))}
    </nav>
  )
}
