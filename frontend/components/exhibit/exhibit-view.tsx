'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Play, X } from 'lucide-react'
import { Brand } from '@/components/brand'
import { Calendar } from '@/components/exhibit/calendar'
import { LikeButton } from '@/components/exhibit/like-button'
import { Snow } from '@/components/exhibit/snow'
import { api } from '@/lib/api'
import type { Exhibition, ExhibitHall, ExhibitWork, HallSlug } from '@/lib/exhibit'
import { usd } from '@/lib/format'
import type { T } from '@/lib/i18n'
import { useSetLocale, useT } from '@/lib/i18n-client'
import { cn } from '@/lib/utils'

// Everything is on one page and open at once: the hero, then a painted wall per task with the works on it.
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

  return (
    <div className="ny text-[18px] leading-[1.45]">
      <Hero />
      <main id="main-content" tabIndex={-1}>
        {data?.halls.map((hall) => <Hall key={hall.slug} hall={hall} onLike={onLike} />)}
        {!data && (
          <section className="bg-ny-frost px-5 py-24 text-center text-ny-ink">
            {failed ? (
              <>
                <p>{t('Работы не загрузились.', 'The works didn’t load.')}</p>
                <button type="button" onClick={() => void load()} className="mt-4 h-13 cursor-pointer rounded-full bg-ny-ink px-7 font-bold text-ny-paper">{t('Попробовать ещё раз', 'Try again')}</button>
              </>
            ) : <p>{t('Развешиваем работы…', 'Hanging the works…')}</p>}
          </section>
        )}
      </main>
      <Exit />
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

const WALLS: Record<HallSlug, string> = {
  dog: 'bg-ny-frost text-ny-ink',
  film: 'bg-ny-wine text-ny-cream',
  duck: 'bg-ny-spruce text-ny-cream',
}

const wrap = 'mx-auto w-full max-w-[1320px] px-5 sm:px-8'

function Hero() {
  const t = useT()
  const setLocale = useSetLocale()
  return (
    <header className="relative isolate overflow-hidden bg-ny-mandarin text-ny-ink">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-10 focus:bg-ny-paper focus:px-4 focus:py-2">{t('К работам', 'Skip to the works')}</a>
      <Snow className="absolute inset-0 -z-10 size-full" />
      <div className={cn(wrap, 'flex items-center justify-between pt-5')}>
        <Brand />
        <button type="button" lang={t.locale === 'ru' ? 'en' : 'ru'} onClick={() => setLocale(t.locale === 'ru' ? 'en' : 'ru')}
          className="-mr-3 flex h-11 cursor-pointer items-center px-3 text-[16px] font-bold underline-offset-4 hover:underline">
          {t.locale === 'ru' ? 'English' : 'По-русски'}
        </button>
      </div>
      <div className={cn(wrap, 'grid items-center gap-x-16 gap-y-10 pt-8 pb-14 lg:grid-cols-[minmax(0,1fr)_auto] lg:pt-10 lg:pb-20')}>
        <div>
          <h1 className="ny-display text-[clamp(4rem,11.5vw,10.5rem)]">{t('Нейросети встречают Новый год', 'AIs ring in the New Year')}</h1>
          <p className="mt-6 max-w-[34em] text-[19px] font-medium sm:text-[22px] sm:leading-[1.4]">
            {t('Я дал нейросетям три задания: поздравить собаку, снять кино про праздник и сделать сайт, где можно заслужить рецепт утки. Вот всё, что получилось. Понравилось — ставьте сердечко.',
              'I gave AIs three tasks: greet a dog, shoot a holiday film and build a site where you can earn a duck recipe. Here is everything they made. Like it? Give it a heart.')}
          </p>
          <nav aria-label={t('Залы', 'Halls')} className="mt-7 flex flex-wrap gap-2.5">
            {(['dog', 'film', 'duck'] as const).map((slug) => (
              <a key={slug} href={`#${slug}`} className={cn('flex h-13 items-center rounded-full px-6 text-[19px] font-bold transition-transform hover:-translate-y-0.5', WALLS[slug])}>{hallText(slug, t).short}</a>
            ))}
          </nav>
        </div>
        <Calendar className="mx-auto rotate-2 lg:mr-6" />
      </div>
    </header>
  )
}

function Hall({ hall, onLike }: { hall: ExhibitHall; onLike: (id: string, likes: number, liked: boolean) => void }) {
  const t = useT()
  const text = hallText(hall.slug, t)
  const [open, setOpen] = useState<number | null>(null) // the picture shown in full
  const pictures = hall.works.filter((w) => kindOf(w) === 'picture')
  if (!text) return null
  return (
    <section id={hall.slug} aria-labelledby={`${hall.slug}-title`} className={WALLS[hall.slug]}>
      <div className={cn(wrap, 'py-16 sm:py-24')}>
        <div className="flex flex-col gap-x-16 gap-y-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[46rem]">
            <h2 id={`${hall.slug}-title`} className="ny-display text-[clamp(3.5rem,8.5vw,7.5rem)]">{text.title}</h2>
            <p className="mt-5 max-w-[36em] sm:text-[20px]">{text.text}</p>
            {hall.prompt && (
              <details className="mt-4 max-w-[36em]">
                <summary className="flex min-h-11 w-fit cursor-pointer items-center font-bold underline decoration-2 underline-offset-4">{t('Задание слово в слово', 'The task, word for word')}</summary>
                <p lang="ru" className="mt-2 border-l-4 border-current pl-5 whitespace-pre-wrap">{hall.prompt}</p>
              </details>
            )}
          </div>
          {hall.source && (
            <figure className="w-44 shrink-0 rotate-2 bg-ny-paper p-2.5 pb-3 text-ny-ink shadow-xl shadow-ny-ink/25 sm:w-56">
              <a href={hall.source.url} target="_blank" rel="noopener">
                <img src={hall.source.url} width={hall.source.w || undefined} height={hall.source.h || undefined} alt={hall.slug === 'dog' ? t('Фотография собаки, с которой работали нейросети', 'The dog’s photo the models worked from') : t('Исходный материал', 'Source material')} className="h-auto w-full" />
              </a>
              <figcaption className="pt-2.5 text-center text-[16px] font-bold">{t('Оригинал', 'The original')}</figcaption>
            </figure>
          )}
        </div>
        {hall.works.length ? (
          <div className="mt-12 grid items-start gap-x-10 gap-y-16 sm:mt-16 md:grid-cols-2">
            {hall.works.map((w) => <WorkCard key={w.id} work={w} onLike={onLike} onOpen={() => setOpen(pictures.indexOf(w))} />)}
          </div>
        ) : (
          <p className="ny-display mt-14 border-4 border-dashed border-current/40 px-6 py-20 text-center text-[clamp(2rem,4vw,3.25rem)]">{t('Краска ещё сохнет. Скоро повесим', 'The paint is still wet. Hanging soon')}</p>
        )}
      </div>
      {open !== null && <Lightbox works={pictures} start={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

function kindOf(w: ExhibitWork): 'video' | 'app' | 'picture' {
  if (w.app_url) return 'app'
  return w.media?.type.startsWith('video/') ? 'video' : 'picture'
}

function alt(w: ExhibitWork, t: T) {
  return t(`Работа ${w.model}`, `The work by ${w.model}`)
}

function WorkCard({ work: w, onLike, onOpen }: { work: ExhibitWork; onLike: (id: string, likes: number, liked: boolean) => void; onOpen: () => void }) {
  const t = useT()
  const kind = kindOf(w)
  const img = w.preview && <img src={w.preview.url} width={w.preview.w || undefined} height={w.preview.h || undefined} alt={alt(w, t)} loading="lazy" decoding="async" className="h-auto w-full" />
  const facts = [
    w.tool,
    w.cost_usd != null && (w.cost_usd === 0 ? t('бесплатно', 'free') : usd(w.cost_usd)),
    w.seconds != null && took(w.seconds, t),
    w.attempts != null && (w.attempts === 1 ? t('с первой попытки', 'first try') : t(`с ${w.attempts}-й попытки`, `${w.attempts} tries`)),
  ].filter(Boolean)
  return (
    <article>
      {kind === 'video' ? <Film work={w} /> : kind === 'app' ? (
        <a href={w.app_url} target="_blank" rel="noopener noreferrer" aria-label={t(`Открыть сайт от ${w.model}`, `Open the site by ${w.model}`)}
          className="group relative block overflow-hidden rounded-xl bg-ny-paper shadow-2xl shadow-ny-ink/40">
          {img}
          <span className="absolute right-4 bottom-4 flex h-13 items-center gap-2 rounded-full bg-ny-mandarin px-6 text-[19px] font-bold text-ny-ink transition-transform group-hover:-translate-y-0.5">
            {t('Зайти на сайт', 'Go to the site')}<ArrowUpRight aria-hidden className="size-5" />
          </span>
        </a>
      ) : (
        <button type="button" onClick={onOpen} aria-label={t(`Открыть во весь экран: ${w.model}`, `Open full screen: ${w.model}`)}
          className="block w-full cursor-zoom-in bg-ny-paper p-3 shadow-2xl shadow-ny-ink/30 sm:p-4">{img}</button>
      )}
      <div className="mt-6 flex items-start justify-between gap-5">
        <h3 className="ny-display min-w-0 self-center text-[clamp(2.5rem,4.5vw,3.5rem)] break-words">{w.model}</h3>
        <LikeButton work={w} onChange={onLike} />
      </div>
      {facts.length > 0 && <p className="mt-3 font-medium">{facts.join(' · ')}</p>}
      {w.note && <p className="mt-2 max-w-[36em] whitespace-pre-wrap">{w.note}</p>}
    </article>
  )
}

function took(s: number, t: T) {
  if (s < 90) return t.plural(s, ['{n} секунда', '{n} секунды', '{n} секунд'], ['{n} second', '{n} seconds'])
  return t.plural(Math.round(s / 60), ['{n} минута', '{n} минуты', '{n} минут'], ['{n} minute', '{n} minutes'])
}

// Only the poster loads with the page; the video itself comes with the first tap on play. One plays at a time.
function Film({ work: w }: { work: ExhibitWork }) {
  const t = useT()
  const ref = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  function play() {
    setStarted(true)
    void ref.current?.play().catch(() => {})
  }
  return (
    <div className="relative bg-black shadow-2xl shadow-black/50">
      <video ref={ref} src={w.media!.url} poster={w.preview?.url} width={w.preview?.w || 1280} height={w.preview?.h || 720}
        preload="none" playsInline controls={started} aria-label={alt(w, t)} className="h-auto max-h-[80vh] w-full"
        onPlay={(e) => document.querySelectorAll('video').forEach((v) => v !== e.currentTarget && v.pause())} />
      {!started && (
        <button type="button" onClick={play} aria-label={t(`Смотреть: ${w.model}`, `Play: ${w.model}`)} className="group absolute inset-0 flex cursor-pointer items-end p-3 sm:p-5">
          {/* In the corner: in the middle it would cover the faces. */}
          <span className="flex size-14 sm:size-20 items-center justify-center rounded-full bg-ny-mandarin text-ny-ink transition-transform group-hover:scale-105"><Play aria-hidden className="ml-1 size-6 fill-current sm:size-9" /></span>
        </button>
      )}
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
          <p aria-live="polite" className="ny-display min-w-0 truncate py-1 text-[36px] sm:text-[48px]">{w.model}</p>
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

function Exit() {
  const t = useT()
  return (
    <footer className="bg-ny-mandarin text-ny-ink">
      <div className={cn(wrap, 'py-16 sm:py-20')}>
        <h2 className="ny-display text-[clamp(3.5rem,8.5vw,7.5rem)]">{t('С Новым годом!', 'Happy New Year!')}</h2>
        <a href="https://t.me/artur_speaking" target="_blank" rel="noopener"
          className="mt-8 flex h-13 w-fit items-center gap-3 rounded-full bg-ny-ink pr-6 pl-4 text-[19px] font-bold text-ny-paper transition-transform hover:-translate-y-0.5">
          {/* Telegram's mark: lucide has no brand icons. */}
          <svg aria-hidden viewBox="0 0 24 24" className="size-7 fill-current"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" /></svg>
          {t('Мой канал', 'My channel')}
        </a>
      </div>
    </footer>
  )
}
