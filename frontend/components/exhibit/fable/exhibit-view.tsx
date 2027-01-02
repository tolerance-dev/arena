'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Play, X } from 'lucide-react'
import { Brand } from '@/components/brand'
import { Calendar } from '@/components/exhibit/calendar'
import { Garland } from '@/components/exhibit/fable/garland'
import { HEART, LikeButton } from '@/components/exhibit/fable/like-button'
import { Snow } from '@/components/exhibit/snow'
import { api } from '@/lib/api'
import type { Exhibition, ExhibitHall, ExhibitWork, HallSlug } from '@/lib/exhibit'
import { usd } from '@/lib/format'
import type { T } from '@/lib/i18n'
import { useSetLocale, useT } from '@/lib/i18n-client'
import { cn } from '@/lib/utils'

const HALLS: HallSlug[] = ['dog', 'film', 'duck']

// Everything is on one page and open at once: the hero with a ticket to each hall, then a painted wall per task with
// the works on it. Each hall hangs its works its own way: prints on tape, films on a strip, sites in a browser.
export function ExhibitView({ initial }: { initial: Exhibition | null }) {
  const t = useT()
  const [data, setData] = useState(initial)
  const [failed, setFailed] = useState(false)

  // The server's copy may be a minute old and doesn't know whose hearts are whose.
  const load = useCallback(async () => {
    setFailed(false)
    try {
      setData(await api<Exhibition>('/exhibit'))
    } catch {
      setFailed(true)
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const onLike = useCallback((id: string, likes: number, liked: boolean) => {
    setData((d) => d && { halls: d.halls.map((h) => ({ ...h, works: h.works.map((w) => (w.id === id ? { ...w, likes, liked } : w)) })) })
  }, [])

  const works = data?.halls.flatMap((h) => h.works) ?? []
  return (
    <div className="ny ny3 text-[18px] leading-[1.45]">
      <Hero halls={data?.halls} />
      <Ribbon names={works.map((w) => w.model)} />
      <main id="main-content" tabIndex={-1}>
        {data?.halls.map((hall, i) => <Hall key={hall.slug} hall={hall} n={i + 1} of={data.halls.length} onLike={onLike} />)}
        {!data && (
          <section className="bg-ny-frost px-5 py-32 text-center text-ny-ink">
            {failed ? (
              <>
                <p>{t('Работы не загрузились.', 'The works didn’t load.')}</p>
                <button type="button" onClick={() => void load()} className="mt-4 h-13 cursor-pointer rounded-full bg-ny-ink px-7 font-bold text-ny-paper">{t('Попробовать ещё раз', 'Try again')}</button>
              </>
            ) : <p>{t('Развешиваем работы…', 'Hanging the works…')}</p>}
          </section>
        )}
      </main>
      <Exit hearts={works.reduce((sum, w) => sum + w.likes, 0)} />
      {data && <HallNav halls={data.halls.map((h) => h.slug)} />}
    </div>
  )
}

function hallText(slug: HallSlug, t: T) {
  switch (slug) {
    case 'dog': return {
      short: t('Собака', 'The dog'),
      title: t('Поздравить собаку', 'Greet the dog'),
      text: t('Эту собаку я встретил, когда жил в Таиланде, и она до сих пор моя любимая. Нейросети получили её фотографию и просьбу сделать новогоднюю открытку. Главное, чтобы собака была похожа на себя.',
        'I met this dog when I lived in Thailand, and she is still my favourite. The models got her photo and a request for a New Year card. What matters is that the dog looks like herself.'),
    }
    case 'film': return {
      short: t('Кино', 'The film'),
      title: t('Снять кино про праздник', 'Shoot a holiday film'),
      text: t('Я встречаю Новый год с девушкой и её семьёй. Девушка выдуманная, к сожалению. Четыре её брата тоже выдуманные, к счастью.',
        'I celebrate New Year with my girlfriend and her family. The girlfriend is made up, sadly. So are her four brothers, luckily.'),
    }
    case 'duck': return {
      short: t('Утка', 'The duck'),
      title: t('Заслужить утку', 'Earn the duck'),
      text: t('Сайт новогодних пожеланий: написал три — получил одно в ответ и рецепт утки в духовке. Сайты настоящие, заходите. Только ваши письма я никому не пересылаю, а отвечают готовыми пожеланиями: так спокойнее.',
        'A New Year wishes site: write three and get one back, with a roast duck recipe. The sites are real, go in. Your letters aren’t passed on to anyone, though, and the replies are ready-made: it’s calmer that way.'),
    }
  }
}

// --ny-stroke: the colour a hall's outlined number is drawn in (the wall's text colour).
const WALLS: Record<HallSlug, string> = {
  dog: 'bg-ny-frost text-ny-ink [--ny-stroke:var(--ny-ink)]',
  film: 'bg-ny-wine text-ny-cream [--ny-stroke:var(--ny-cream)]',
  duck: 'bg-ny-spruce text-ny-cream [--ny-stroke:var(--ny-cream)]',
}

const wrap = 'mx-auto w-full max-w-[1320px] px-5 sm:px-8'

const worksCount = (n: number, t: T) => t.plural(n, ['{n} работа', '{n} работы', '{n} работ'], ['{n} work', '{n} works'])

function Hero({ halls }: { halls: ExhibitHall[] | undefined }) {
  const t = useT()
  const setLocale = useSetLocale()
  return (
    <header className="relative isolate overflow-hidden bg-ny-mandarin text-ny-ink">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-10 focus:bg-ny-paper focus:px-4 focus:py-2">{t('К работам', 'Skip to the works')}</a>
      <Snow className="absolute inset-0 -z-10 size-full" />
      <Garland className="absolute inset-x-0 top-0 -z-10" />
      <div className={cn(wrap, 'flex items-center justify-between pt-13 sm:pt-16')}>
        <Brand />
        <button type="button" lang={t.locale === 'ru' ? 'en' : 'ru'} onClick={() => setLocale(t.locale === 'ru' ? 'en' : 'ru')}
          className="-mr-3 flex h-11 cursor-pointer items-center px-3 text-[16px] font-bold underline-offset-4 hover:underline">
          {t.locale === 'ru' ? 'English' : 'По-русски'}
        </button>
      </div>
      <div className={cn(wrap, 'grid items-center gap-x-16 gap-y-9 pt-7 pb-20 sm:pb-24 lg:grid-cols-[minmax(0,1fr)_auto]')}>
        <div>
          <h1 className="ny-display text-[clamp(4rem,11.5vw,10.25rem)]">{t('Нейросети встречают Новый год', 'AIs ring in the New Year')}</h1>
          <p className="mt-6 max-w-[34em] text-[19px] font-medium sm:text-[22px] sm:leading-[1.4]">
            {t('Я дал нейросетям три задания: поздравить собаку, снять кино про праздник и сделать сайт, где можно заслужить рецепт утки. Вот всё, что получилось. Понравилось — ставьте сердечко.',
              'I gave AIs three tasks: greet a dog, shoot a holiday film and build a site where you can earn a duck recipe. Here is everything they made. Like it? Give it a heart.')}
          </p>
        </div>
        {/* On a phone the tickets come before the calendar: they are the way in. */}
        <Calendar className="mx-auto rotate-3 max-lg:order-last lg:mr-6" />
        <nav aria-label={t('Залы', 'Halls')} className="grid gap-3 sm:grid-cols-3 sm:gap-4 lg:col-span-2">
          {HALLS.map((slug, i) => <Ticket key={slug} slug={slug} n={i + 1} works={halls?.find((h) => h.slug === slug)?.works.length} />)}
        </nav>
      </div>
    </header>
  )
}

// A ticket to a hall, in the colour of its wall. The notches are cut from the inner block, so the link keeps its
// focus ring.
function Ticket({ slug, n, works }: { slug: HallSlug; n: number; works: number | undefined }) {
  const t = useT()
  return (
    <a href={`#${slug}`} className="group block transition-transform duration-200 hover:-translate-y-1 hover:-rotate-1">
      <span className={cn('ny-ticket flex min-h-[4.75rem] items-stretch sm:min-h-[5.75rem]', WALLS[slug])}>
        <span aria-hidden className="ny-display flex w-[4.75rem] shrink-0 items-center justify-center border-r-2 border-dashed border-current/45 pb-1 text-[46px] sm:text-[58px]">{n}</span>
        <span className="flex min-w-0 flex-1 items-center justify-between gap-3 px-5 py-2.5 sm:max-lg:px-3.5">
          <span className="min-w-0">
            <span className="ny-display block truncate py-0.5 text-[34px] lg:text-[42px]">{hallText(slug, t).short}</span>
            <span className="block text-[15px] font-bold">{works ? worksCount(works, t) : works === 0 ? t('скоро', 'soon') : t(`зал ${n}`, `hall ${n}`)}</span>
          </span>
          {/* Three in a row on a tablet leave no room for it. */}
          <ArrowDown aria-hidden className="size-6 shrink-0 transition-transform duration-200 group-hover:translate-y-1 sm:max-lg:hidden" />
        </span>
      </span>
    </a>
  )
}

function Star({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden className={className}><path d="M12 0c1 7 5 11 12 12-7 1-11 5-12 12-1-7-5-11-12-12 7-1 11-5 12-12z" /></svg>
}

// A black ribbon across the edge of the hero with everyone taking part running along it.
function Ribbon({ names }: { names: string[] }) {
  if (!names.length) return null
  // Enough names to outrun a wide screen, then the lot twice: the line moves by one copy and starts over unseen.
  const row = Array.from({ length: Math.ceil(12 / names.length) }, () => names).flat()
  return (
    <div aria-hidden className="relative z-10 h-0">
      <div className="absolute -inset-x-8 top-0 -translate-y-1/2 -rotate-[1.2deg] overflow-hidden bg-ny-ink py-2 text-ny-cream shadow-xl shadow-ny-ink/30 sm:py-2.5">
        <div className="ny-run flex w-max" style={{ '--ny-run-s': `${row.length * 5}s` } as React.CSSProperties}>
          {[0, 1].map((copy) => (
            <ul key={copy} className="flex shrink-0">
              {row.map((name, i) => (
                <li key={i} className="ny-display flex items-center gap-5 pt-1 pl-5 text-[28px] whitespace-nowrap sm:gap-7 sm:pl-7 sm:text-[38px]">
                  {name}<Star className="size-4 fill-ny-mandarin sm:size-5" />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  )
}

function Hall({ hall, n, of, onLike }: { hall: ExhibitHall; n: number; of: number; onLike: (id: string, likes: number, liked: boolean) => void }) {
  const t = useT()
  const text = hallText(hall.slug, t)
  const [open, setOpen] = useState<number | null>(null) // the picture shown in full
  const pictures = hall.works.filter((w) => kindOf(w) === 'picture')
  if (!text) return null
  return (
    <section id={hall.slug} aria-labelledby={`${hall.slug}-title`} className={cn('relative isolate overflow-hidden', WALLS[hall.slug])}>
      <span aria-hidden className="ny-display ny-outline absolute top-10 right-[max(1rem,calc(50vw-41rem))] -z-10 text-[clamp(15rem,36vw,34rem)] leading-[0.8]">{n}</span>
      <div className={cn(wrap, 'pt-24 pb-20 sm:pt-32 sm:pb-28')}>
        <div className="ny-rise flex flex-col gap-x-16 gap-y-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[48rem]">
            <p className="mb-5 flex h-9 w-fit items-center rounded-full border-2 border-current px-4 text-[15px] font-bold tracking-[0.08em] uppercase">{t(`Зал ${n} из ${of}`, `Hall ${n} of ${of}`)}</p>
            <h2 id={`${hall.slug}-title`} className="ny-display text-[clamp(3.75rem,9.5vw,8.75rem)]">{text.title}</h2>
            <p className="mt-6 max-w-[36em] sm:text-[20px]">{text.text}</p>
            {hall.prompt && (
              <details className="mt-4 max-w-[36em]">
                <summary className="flex min-h-11 w-fit cursor-pointer items-center font-bold underline decoration-2 underline-offset-4">{t('Задание слово в слово', 'The task, word for word')}</summary>
                <p lang="ru" className="mt-2 border-l-4 border-current pl-5 whitespace-pre-wrap">{hall.prompt}</p>
              </details>
            )}
          </div>
          {hall.source && (
            <figure className="relative w-44 shrink-0 rotate-3 bg-ny-paper p-2.5 pb-3 text-ny-ink shadow-xl shadow-ny-ink/25 sm:w-56">
              <Tape />
              <a href={hall.source.url} target="_blank" rel="noopener">
                <img src={hall.source.url} width={hall.source.w || undefined} height={hall.source.h || undefined} alt={hall.slug === 'dog' ? t('Фотография собаки, с которой работали нейросети', 'The dog’s photo the models worked from') : t('Исходный материал', 'Source material')} className="h-auto w-full" />
              </a>
              <figcaption className="pt-2.5 text-center text-[16px] font-bold">{t('Оригинал', 'The original')}</figcaption>
            </figure>
          )}
        </div>
        {hall.works.length ? (
          <div className={cn('mt-14 grid sm:mt-20', hall.slug === 'film' ? 'gap-y-20 sm:gap-y-28' : 'items-start gap-x-12 gap-y-16 md:grid-cols-2',
            // Prints hang at two heights, like a wall someone filled by eye.
            hall.slug === 'dog' && 'md:[&>*:nth-child(even)]:mt-24')}>
            {hall.works.map((w, i) => (
              <WorkCard key={w.id} work={w} index={i} wide={hall.slug === 'film'} onLike={onLike} onOpen={() => setOpen(pictures.indexOf(w))} />
            ))}
          </div>
        ) : (
          <p className="ny-display mt-14 border-4 border-dashed border-current/40 px-6 py-20 text-center text-[clamp(2rem,4vw,3.25rem)]">{t('Краска ещё сохнет. Скоро повесим', 'The paint is still wet. Hanging soon')}</p>
        )}
      </div>
      {open !== null && <Lightbox works={pictures} start={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

// A strip of masking tape that holds a print to the wall.
function Tape() {
  return <span aria-hidden className="absolute -top-3.5 left-1/2 z-10 h-7 w-28 -translate-x-1/2 -rotate-3 bg-ny-cream/85 shadow-sm shadow-ny-ink/20" />
}

function kindOf(w: ExhibitWork): 'video' | 'app' | 'picture' {
  if (w.app_url) return 'app'
  return w.media?.type.startsWith('video/') ? 'video' : 'picture'
}

function alt(w: ExhibitWork, t: T) {
  return t(`Работа ${w.model}`, `The work by ${w.model}`)
}

// The site's address as a browser shows it.
function host(url: string) {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

// A work and its label. `wide` (the film hall) gives the work most of the row and sets the label beside it, on
// alternating sides; elsewhere the label is under the work.
function WorkCard({ work: w, index, wide, onLike, onOpen }: { work: ExhibitWork; index: number; wide: boolean; onLike: (id: string, likes: number, liked: boolean) => void; onOpen: () => void }) {
  const t = useT()
  const kind = kindOf(w)
  const flip = wide && index % 2 === 1
  const img = w.preview && <img src={w.preview.url} width={w.preview.w || undefined} height={w.preview.h || undefined} alt={alt(w, t)} loading="lazy" decoding="async" className="h-auto w-full" />
  const facts = [
    w.tool,
    w.cost_usd != null && (w.cost_usd === 0 ? t('бесплатно', 'free') : usd(w.cost_usd)),
    w.seconds != null && took(w.seconds, t),
    w.attempts != null && (w.attempts === 1 ? t('с первой попытки', 'first try') : t(`с ${w.attempts}-й попытки`, `${w.attempts} tries`)),
  ].filter(Boolean)
  return (
    <article className={cn('ny-rise min-w-0', wide && 'grid items-end gap-x-12 gap-y-6',
      wide && (flip ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)]' : 'lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]'))}>
      <div className={cn('min-w-0', flip && 'lg:order-last')}>
        {kind === 'video' ? <Film work={w} /> : kind === 'app' ? (
          <a href={w.app_url} target="_blank" rel="noopener noreferrer" aria-label={t(`Открыть сайт от ${w.model}`, `Open the site by ${w.model}`)}
            className="group relative block overflow-hidden rounded-xl bg-ny-paper text-ny-ink shadow-2xl shadow-ny-ink/40 transition-transform duration-300 hover:-translate-y-1.5">
            {/* The browser's bar: these are live sites, not pictures of them. */}
            <span aria-hidden className="flex h-11 items-center gap-2 border-b-2 border-ny-ink/10 px-4">
              <span className="size-3 rounded-full bg-ny-red" /><span className="size-3 rounded-full bg-ny-mandarin" /><span className="size-3 rounded-full bg-ny-spruce" />
              <span className="ml-3 min-w-0 flex-1 truncate rounded-full bg-ny-ink/8 px-4 py-1 text-[14px] font-medium">{host(w.app_url)}</span>
            </span>
            {img}
            <span className="absolute right-4 bottom-4 flex h-13 items-center gap-2 rounded-full bg-ny-mandarin px-6 text-[19px] font-bold text-ny-ink shadow-lg shadow-ny-ink/30 transition-transform duration-300 group-hover:scale-105">
              {t('Зайти на сайт', 'Go to the site')}<ArrowUpRight aria-hidden className="size-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </a>
        ) : (
          <button type="button" onClick={onOpen} aria-label={t(`Открыть во весь экран: ${w.model}`, `Open full screen: ${w.model}`)}
            className={cn('relative block w-full cursor-zoom-in bg-ny-paper p-3 shadow-2xl shadow-ny-ink/30 transition-transform duration-300 hover:scale-[1.015] hover:rotate-0 sm:p-4',
              index % 2 ? 'rotate-[1.2deg]' : '-rotate-[1.2deg]')}>
            <Tape />{img}
          </button>
        )}
      </div>
      {/* Beside a film the label reads top to bottom and the heart closes it; under a work the heart sits by the name. */}
      <div className={cn('min-w-0', wide ? 'lg:flex lg:flex-col lg:pb-3' : 'mt-7')}>
        <div className={cn('flex items-start justify-between gap-5', wide && 'lg:contents')}>
          <h3 className={cn('ny-display min-w-0 self-center break-words', wide ? 'text-[clamp(2.75rem,6vw,5.75rem)] lg:self-start' : 'text-[clamp(2.5rem,4.5vw,3.75rem)]')}>{w.model}</h3>
          <LikeButton work={w} onChange={onLike} className={cn(wide && 'lg:order-last lg:mt-6 lg:w-fit')} />
        </div>
        {facts.length > 0 && <p className="mt-3 font-medium">{facts.join(' · ')}</p>}
        {w.note && <p className="mt-2 max-w-[36em] whitespace-pre-wrap">{w.note}</p>}
      </div>
    </article>
  )
}

function took(s: number, t: T) {
  if (s < 90) return t.plural(s, ['{n} секунда', '{n} секунды', '{n} секунд'], ['{n} second', '{n} seconds'])
  return t.plural(Math.round(s / 60), ['{n} минута', '{n} минуты', '{n} минут'], ['{n} minute', '{n} minutes'])
}

// A frame of film between two perforated edges. Only the poster loads with the page; the video itself comes with the
// first tap on play. One plays at a time.
function Film({ work: w }: { work: ExhibitWork }) {
  const t = useT()
  const ref = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  function play() {
    setStarted(true)
    void ref.current?.play().catch(() => {})
  }
  return (
    <div className="bg-ny-ink shadow-2xl shadow-black/50">
      <div aria-hidden className="ny-perf" />
      <div className="relative bg-black">
        <video ref={ref} src={w.media!.url} poster={w.preview?.url} width={w.preview?.w || 1280} height={w.preview?.h || 720}
          preload="none" playsInline controls={started} aria-label={alt(w, t)} className="h-auto max-h-[80vh] w-full"
          onPlay={(e) => document.querySelectorAll('video').forEach((v) => v !== e.currentTarget && v.pause())} />
        {!started && (
          <button type="button" onClick={play} aria-label={t(`Смотреть: ${w.model}`, `Play: ${w.model}`)} className="group absolute inset-0 flex cursor-pointer items-end p-3 sm:p-5">
            {/* In the corner: in the middle it would cover the faces. */}
            <span className="flex size-14 items-center justify-center rounded-full bg-ny-mandarin text-ny-ink shadow-lg shadow-black/40 transition-transform duration-300 group-hover:scale-110 sm:size-20"><Play aria-hidden className="ml-1 size-6 fill-current sm:size-9" /></span>
          </button>
        )}
      </div>
      <div aria-hidden className="ny-perf" />
    </div>
  )
}

// A picture in full; the arrows swap it for the next model's in the same place, which is the easiest way to compare.
function Lightbox({ works, start, onClose }: { works: ExhibitWork[]; start: number; onClose: () => void }) {
  const t = useT()
  const ref = useRef<HTMLDialogElement>(null)
  const [i, setI] = useState(start)
  const w = works[i]
  const step = (d: number) => setI((v) => (v + d + works.length) % works.length)
  useEffect(() => {
    const el = ref.current
    el?.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = '' }
  }, [])
  const round = 'flex size-13 cursor-pointer items-center justify-center rounded-full bg-ny-paper text-ny-ink'
  return (
    <dialog ref={ref} aria-label={alt(w, t)} onClose={onClose}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1) }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ny-ink text-ny-paper">
      <div className="flex h-full flex-col">
        <button type="button" tabIndex={-1} aria-hidden onClick={() => ref.current?.close()} className="flex min-h-0 flex-1 cursor-zoom-out items-center justify-center p-3 sm:p-6">
          <img key={w.id} src={(w.media ?? w.preview)?.url} alt={alt(w, t)} className="max-h-full max-w-full object-contain" />
        </button>
        <div className="flex items-center justify-between gap-4 px-4 pb-5 sm:px-8">
          <p aria-live="polite" className="ny-display min-w-0 truncate py-1 text-[36px] sm:text-[48px]">
            {w.model}{works.length > 1 && <span className="ml-4 text-ny-paper/50">{i + 1}/{works.length}</span>}
          </p>
          <div className="flex shrink-0 gap-2.5">
            {works.length > 1 && <>
              <button type="button" className={round} onClick={() => step(-1)} aria-label={t('Предыдущая', 'Previous')}><ArrowLeft /></button>
              <button type="button" className={round} onClick={() => step(1)} aria-label={t('Следующая', 'Next')}><ArrowRight /></button>
            </>}
            <button type="button" className={round} onClick={() => ref.current?.close()} aria-label={t('Закрыть', 'Close')}><X /></button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

// The halls again, in reach of a thumb, while the visitor is inside one: the hero's tickets are a long way up by then.
function HallNav({ halls }: { halls: HallSlug[] }) {
  const t = useT()
  const [current, setCurrent] = useState<string | null>(null)
  const key = halls.join()
  useEffect(() => {
    const els = key.split(',').flatMap((slug) => document.getElementById(slug) ?? [])
    // A hall is the current one while it crosses the middle of the screen.
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) setCurrent(e.target.id)
        else setCurrent((c) => (c === e.target.id ? null : c))
      }
    }, { rootMargin: '-50% 0px -50% 0px' })
    els.forEach((el) => seen.observe(el))
    return () => seen.disconnect()
  }, [key])
  const shown = current !== null
  return (
    <nav aria-label={t('Залы', 'Halls')} inert={!shown}
      className={cn('pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex justify-center px-4 transition-[translate,opacity] duration-300',
        shown ? 'opacity-100' : 'translate-y-6 opacity-0')}>
      <div className={cn('flex gap-1 rounded-full bg-ny-ink p-1.5 text-ny-cream shadow-2xl shadow-ny-ink/50', shown && 'pointer-events-auto')}>
        {halls.map((slug) => (
          <a key={slug} href={`#${slug}`} aria-current={slug === current ? 'true' : undefined}
            className={cn('flex h-11 items-center rounded-full px-5 text-[17px] font-bold transition-colors duration-200', slug === current ? 'bg-ny-mandarin text-ny-ink' : 'hover:bg-ny-cream/15')}>
            {hallText(slug, t).short}
          </a>
        ))}
      </div>
    </nav>
  )
}

function Exit({ hearts }: { hearts: number }) {
  const t = useT()
  return (
    <footer className="relative isolate overflow-hidden bg-ny-mandarin text-ny-ink">
      <Snow className="absolute inset-0 -z-10 size-full" />
      <Garland className="absolute inset-x-0 top-0 -z-10" />
      <div className={cn(wrap, 'pt-28 pb-24 sm:pt-36 sm:pb-28')}>
        <h2 className="ny-display ny-rise text-[clamp(4.5rem,15.5vw,15rem)]">{t('С Новым годом!', 'Happy New Year!')}</h2>
        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5">
          <a href="https://t.me/artur_speaking" target="_blank" rel="noopener"
            className="flex h-13 w-fit items-center gap-3 rounded-full bg-ny-ink pr-6 pl-4 text-[19px] font-bold text-ny-paper transition-transform hover:-translate-y-0.5">
            {/* Telegram's mark: lucide has no brand icons. */}
            <svg aria-hidden viewBox="0 0 24 24" className="size-7 fill-current"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" /></svg>
            {t('Мой канал', 'My channel')}
          </a>
          {hearts > 0 && (
            <p className="flex items-center gap-2.5 text-[19px] font-bold">
              <svg viewBox="0 0 24 24" aria-hidden className="size-6 fill-ny-red"><path d={HEART} /></svg>
              {t.plural(hearts, [`${t.num(hearts)} сердечко на выставке`, `${t.num(hearts)} сердечка на выставке`, `${t.num(hearts)} сердечек на выставке`], [`${t.num(hearts)} heart at the exhibition`, `${t.num(hearts)} hearts at the exhibition`])}
            </p>
          )}
        </div>
      </div>
    </footer>
  )
}
