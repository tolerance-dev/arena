'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarDays, X } from 'lucide-react'
import { useT } from '@/lib/i18n-client'
import type { T } from '@/lib/i18n'
import { cn } from '@/lib/utils'

// A tear-off calendar for the Russian New Year holidays, 31 December 2026 to 11 January 2027, the first working day.
// It opens on today's sheet; a tap tears it off.
const FIRST = Date.UTC(2026, 11, 31)
const DAY = 86_400_000

function lines(t: T) {
  return [
    t('Сегодня никого не увольняют', 'Nobody gets fired today'),
    t('Сегодня тоже. Все спят', 'Nor today. Everyone is asleep'),
    t('Оливье ещё держится', 'The potato salad is holding up'),
    t('Оливье держится из последних сил', 'The potato salad is barely holding up'),
    t('Кто-то открыл ноутбук. Закройте', 'Someone opened a laptop. Close it'),
    t('Пусть нейросеть поработает', 'Let the AI do some work'),
    t('Гадаем, кого заменят в 2027-м', 'Guessing who gets replaced in 2027'),
    t('С Рождеством', 'Merry Orthodox Christmas'),
    t('Ёлка смотрит с укором', 'The tree looks at you with reproach'),
    t('Пароль от рабочей почты забыт', 'The work password is forgotten'),
    t('Погладить рубашку. Или кота', 'Iron a shirt. Or pet the cat'),
    t('Пропуск сработал. Не уволили', 'The badge still works. Not fired'),
  ]
}

function Sheet({ day, line, className, ...rest }: { day: number; line: string; className?: string } & React.ComponentProps<'span'>) {
  const t = useT()
  const date = new Date(FIRST + day * DAY)
  const utc = (o: Intl.DateTimeFormatOptions) => t.date(date, { timeZone: 'UTC', ...o })
  const working = day === 11
  return (
    <span className={cn('absolute inset-0 flex flex-col items-center bg-ny-paper px-4 pt-7 pb-5 text-center text-ny-ink', className)} {...rest}>
      <span className="flex w-full items-baseline justify-between border-b-2 border-current pb-1.5 text-[15px] font-bold">
        <span>{utc({ month: 'long' })}</span><span>{utc({ year: 'numeric' }).replace(/\D/g, '')}</span>
      </span>
      <span className={cn('flex-1 pt-3 text-[155px] leading-none font-extrabold tracking-tighter tabular-nums sm:text-[190px]', !working && 'text-ny-red')}>{date.getUTCDate()}</span>
      <span className={cn('text-[17px] font-bold', !working && 'text-ny-red')}>{utc({ weekday: 'long' })}</span>
      <span className="mt-2 flex h-11 items-center border-t border-current/25 pt-2 text-[15px] leading-tight">{line}</span>
    </span>
  )
}

export function Calendar({ className }: { className?: string }) {
  const t = useT()
  const all = lines(t)
  const [day, setDay] = useState(0)
  const [torn, setTorn] = useState<number | null>(null)
  // The server doesn't know the visitor's day, so the page starts on the 31st and turns to today once it is alive.
  useEffect(() => {
    const now = new Date()
    const today = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - FIRST) / DAY)
    if (today > 0 && today < 12) setDay(today)
  }, [])
  const next = (day + 1) % all.length

  function tear() {
    setTorn(day)
    setDay(next)
  }

  return (
    <button type="button" onClick={tear} className={cn('group relative block h-[348px] w-[260px] cursor-pointer select-none sm:h-[404px] sm:w-[300px]', className)}>
      <span className="sr-only">{t('Оторвать листок календаря', 'Tear off a calendar sheet')}</span>
      {/* The sheets underneath, one edge each. */}
      <span aria-hidden className="absolute inset-0 translate-x-2 translate-y-2.5 bg-ny-paper shadow-[0_18px_40px_-12px] shadow-ny-ink/45" />
      <span aria-hidden className="absolute inset-0 translate-x-1 translate-y-[5px] border-r border-b border-ny-ink/20 bg-ny-paper" />
      <Sheet day={day} line={all[day]} className="border-r border-b border-ny-ink/20" />
      {torn !== null && <Sheet key={torn} day={torn} line={all[torn]} aria-hidden className="ny-tear pointer-events-none" onAnimationEnd={() => setTorn(null)} />}
      {/* The binding that holds them. */}
      <span aria-hidden className="absolute -inset-x-1.5 -top-2 flex h-6 items-center justify-between bg-ny-red px-10">
        <span className="size-2.5 rounded-full bg-ny-ink/70" /><span className="size-2.5 rounded-full bg-ny-ink/70" />
      </span>
    </button>
  )
}

// Keep the calendar mounted between visits so the next sheet stays on top.
export function HolidayCalendar() {
  const t = useT()
  const ref = useRef<HTMLDialogElement>(null)
  const label = t('Отрывной календарь', 'Tear-off calendar')
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => ref.current?.showModal()} className="ny-action border border-white/30 bg-white/10 text-white backdrop-blur-md hover:bg-white/20">
        <CalendarDays aria-hidden />{t('Календарь', 'Calendar')}
      </button>
      <dialog ref={ref} aria-label={label} className="ny-calendar m-auto overflow-visible bg-transparent text-white backdrop:bg-[#030623]/85 backdrop:backdrop-blur-sm"
        onClick={(e) => { if (e.target === ref.current) ref.current.close() }}>
        <div className="relative flex flex-col items-center gap-7">
          <button type="button" aria-label={t('Закрыть', 'Close')} onClick={() => ref.current?.close()}
            className="flex size-11 cursor-pointer items-center justify-center self-end rounded-full bg-white/15 hover:bg-white/25"><X /></button>
          <Calendar className="rotate-2" />
          <p className="mt-2 text-center text-sm">{t('Нажмите, чтобы оторвать листок', 'Tap to tear off a sheet')}</p>
        </div>
      </dialog>
    </>
  )
}
