'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, ChevronDown, Clapperboard, FileText, Globe, Images, Maximize2, Menu, PanelsTopLeft, Play, Snowflake, X } from 'lucide-react'
import { Brand } from '@/components/brand'
import { HolidayCalendar } from '@/components/exhibit/astra/calendar'
import { LikeButton } from '@/components/exhibit/astra/like-button'
import { Snow } from '@/components/exhibit/astra/snow'
import { api } from '@/lib/api'
import type { Exhibition, ExhibitHall, ExhibitWork, HallSlug } from '@/lib/exhibit'
import { usd } from '@/lib/format'
import type { T } from '@/lib/i18n'
import { useSetLocale, useT } from '@/lib/i18n-client'
import { cn } from '@/lib/utils'

// Each hall has a permanent anchor, even when none of its works have been published yet.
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
    <div className="ny2 text-base leading-relaxed lg:text-[18px]">
      <Hero />
      <main id="main-content" tabIndex={-1}>
        {data?.halls.map((hall) => <Hall key={hall.slug} hall={hall} onLike={onLike} />)}
        {!data && (
          <section className="bg-ny-paper px-5 py-24 text-center text-ny-ink">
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
      short: t('Открытки', 'Cards'),
      title: t('Поздравить собаку', 'Greet the dog'),
      text: t('Эту собаку я встретил, когда жил в Таиланде, и она до сих пор моя любимая. Нейросети получили её фотографию и просьбу сделать новогоднюю открытку. Главное, чтобы собака была похожа на себя.',
        'I met this dog when I lived in Thailand, and she is still my favourite. The models got her photo and a request for a New Year card. What matters is that the dog looks like herself.'),
    }
    case 'film': return {
      short: t('Кино', 'Films'),
      title: t('Снять кино про праздник', 'Shoot a holiday film'),
      text: t('Я встречаю Новый год с девушкой и её семьёй. Девушка выдуманная, к сожалению. Четыре её брата тоже выдуманные, к счастью.',
        'I celebrate New Year with my girlfriend and her family. The girlfriend is made up, sadly. So are her four brothers, luckily.'),
    }
    case 'duck': return {
      short: t('Сайты', 'Websites'),
      title: t('Заслужить утку', 'Earn the duck'),
      text: t('Сайт новогодних пожеланий: написал три — получил одно в ответ и рецепт утки в духовке. Сайты настоящие, заходите. Только ваши письма я никому не пересылаю, а отвечают готовыми пожеланиями: так спокойнее.',
        'A New Year wishes site: write three and get one back, with a roast duck recipe. The sites are real, go in. Your letters aren’t passed on to anyone, though, and the replies are ready-made: it’s calmer that way.'),
    }
  }
}

const halls = ['dog', 'film', 'duck'] as const
const icons = { dog: Images, film: Clapperboard, duck: PanelsTopLeft }
const wrap = 'mx-auto w-[88%] max-w-[1240px]'

function HallLinks() {
  const t = useT()
  return halls.map((slug) => {
    const Icon = icons[slug]
    return (
      <a key={slug} href={`#${slug}`} onClick={(e) => e.currentTarget.closest<HTMLElement>('nav[popover]')?.hidePopover()}
        className="flex h-11 items-center gap-2 transition-colors hover:text-ny-gold">
        <Icon aria-hidden className="size-4.5" />{hallText(slug, t).short}
      </a>
    )
  })
}

function Hero() {
  const t = useT()
  const setLocale = useSetLocale()
  const [snow, setSnow] = useState(true)
  const lang = t.locale === 'ru' ? 'en' : 'ru'
  return (
    <header id="top" className="ny-hero relative isolate overflow-hidden text-white">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-10 focus:bg-ny-ink focus:px-4 focus:py-2">{t('К работам', 'Skip to the works')}</a>
      <img src="/winter.webp" width="1903" height="826" fetchPriority="high" alt="" className="ny-scene" />
      {snow && <Snow className="pointer-events-none absolute inset-0 -z-10 size-full" />}
      <div className={cn(wrap, 'flex h-17 items-center justify-between gap-1 text-sm font-semibold md:h-20')}>
        <Brand className="min-[370px]:[&>span]:text-xl [&>span]:font-bold min-[370px]:[&>svg]:size-9" />
        <nav aria-label={t('Залы выставки', 'Exhibition halls')} className="hidden gap-5 md:flex lg:gap-9">
          <HallLinks />
        </nav>
        <div className="flex items-center gap-2 sm:gap-4">
          <button type="button" aria-pressed={snow} onClick={() => setSnow(!snow)}
            aria-label={t('Снег', 'Snow')} title={snow ? t('Выключить снег', 'Hide snow') : t('Включить снег', 'Show snow')}
            className="flex size-10 cursor-pointer items-center justify-center rounded-full border border-white/25 transition-colors hover:bg-white/15 aria-pressed:bg-white/10 aria-pressed:text-ny-gold">
            <Snowflake className="size-4.5" aria-hidden />
          </button>
          <button type="button" lang={lang} aria-label={t('English', 'По-русски')} onClick={() => setLocale(lang)}
            className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/5 px-3 transition-colors hover:bg-white/15">
            <Globe aria-hidden className="hidden size-4 sm:block" />{lang.toUpperCase()}
          </button>
          <button type="button" popoverTarget="ny-menu" className="flex size-10 cursor-pointer items-center justify-center md:hidden"
            aria-label={t('Залы выставки', 'Exhibition halls')}><Menu aria-hidden className="size-6" /></button>
          <nav id="ny-menu" popover="auto" aria-label={t('Залы выставки', 'Exhibition halls')}
            className="fixed inset-auto top-29 right-[6%] w-48 rounded-2xl border border-white/20 bg-ny-ink p-3 px-5 text-white shadow-xl md:hidden">
            <HallLinks />
          </nav>
        </div>
      </div>
      <div className={cn(wrap, 'ny-intro')}>
        <p className="ny-label flex items-center gap-2.5 text-ny-gold">
          <Snowflake aria-hidden className="size-5" />{t('Новогодняя выставка', 'New Year exhibition')} 2027
        </p>
        <h1 className="ny2-display mt-5">
          {t('Нейросети', 'AIs ring')}<br />
          {t('встречают', 'in the')}<br />
          <span className="text-ny-gold">{t('Новый год', 'New Year')}</span>
        </h1>
        <p className="ny-lead text-[#e1e4ff]">
          {t('Три задания для нейросетей. Смотрите, что получилось, и ставьте сердечки любимым работам.',
            'Three creative challenges for AI. Explore the results and give your favourites a heart.')}
        </p>
        <div className="ny-actions flex flex-wrap gap-3">
          <a className="ny-action bg-ny-gold text-ny-ink hover:bg-[#ffe698]" href="#main-content">
            {t('Смотреть работы', 'Explore works')}<ArrowDown aria-hidden />
          </a>
          <HolidayCalendar />
        </div>
      </div>
    </header>
  )
}

function Hall({ hall, onLike }: { hall: ExhibitHall; onLike: (id: string, likes: number, liked: boolean) => void }) {
  const t = useT()
  const text = hallText(hall.slug, t)
  const [open, setOpen] = useState<number | null>(null)
  const pictures = hall.works.filter((w) => kindOf(w) === 'picture')
  if (!text) return null
  const index = halls.indexOf(hall.slug)
  const Icon = icons[hall.slug]
  return (
    <section id={hall.slug} aria-labelledby={`${hall.slug}-title`} className="ny-hall">
      <div className={cn(wrap, 'py-12 lg:py-18')}>
        <div className="flex flex-col items-start gap-x-12 gap-y-7 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 max-w-[50rem]">
            <div className="ny-label flex items-center gap-4">
              <span className="flex items-center gap-2 rounded-full bg-current/10 px-3.5 py-2">
                <Icon className="size-4" aria-hidden />{t('Зал', 'Hall')} 0{index + 1}
              </span>
              {text.short}
            </div>
            <h2 id={`${hall.slug}-title`} className="ny2-display mt-5 text-[clamp(1.6rem,3.4vw,3rem)]">{text.title}</h2>
            <p className="mt-4 max-w-[62ch] opacity-85">{text.text}</p>
            {hall.prompt && (
              <details className="group mt-3 max-w-[62ch]">
                <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-[15px] font-semibold hover:underline">
                  <FileText aria-hidden className="size-4.5" />{t('Текст задания', 'Original prompt')}
                  <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
                </summary>
                <p lang="ru" className="mt-2 border-l-2 border-current/30 pl-5 text-base wrap-anywhere whitespace-pre-wrap">{hall.prompt}</p>
              </details>
            )}
          </div>
          {hall.source && (
            <figure className="w-44 shrink-0 rotate-3 self-center rounded-lg bg-white p-2.5 pb-3 text-ny-ink shadow-xl shadow-ny-ink/15 transition-transform hover:rotate-0 md:mr-[6%] lg:w-56">
              <a href={hall.source.url} target="_blank" rel="noopener">
                <img src={hall.source.url} width={hall.source.w || undefined} height={hall.source.h || undefined} alt={hall.slug === 'dog' ? t('Фотография собаки, с которой работали нейросети', 'The dog’s photo the models worked from') : t('Исходный материал', 'Source material')} className="h-auto max-h-72 w-full rounded-sm object-contain" />
              </a>
              <figcaption className="pt-2.5 text-center text-sm font-semibold">{t('Оригинал', 'The original')}</figcaption>
            </figure>
          )}
        </div>
        {hall.works.length ? (
          <div className="mt-9 grid items-start gap-6 md:grid-cols-2 lg:mt-12 lg:gap-8">
            {hall.works.map((w) => <WorkCard key={w.id} work={w} onLike={onLike} onOpen={() => setOpen(pictures.indexOf(w))} />)}
          </div>
        ) : (
          <p className="mt-8 rounded-2xl border border-dashed border-current/30 p-10 text-center">{t('Скоро здесь появятся работы.', 'Works are coming soon.')}</p>
        )}
        <nav className="mt-9 flex items-center justify-between gap-3 text-sm font-semibold" aria-label={text.title}>
          <a className="flex h-11 items-center gap-2 hover:underline" href="#top"><ArrowUp aria-hidden className="size-4"/>{t('Наверх', 'Back to top')}</a>
          {index < halls.length - 1 && <a href={`#${halls[index + 1]}`} className="flex h-11 items-center gap-2 hover:underline">
            {t('Дальше — ', 'Next up — ')}{hallText(halls[index + 1], t).short}<ArrowDown aria-hidden className="size-4" />
          </a>}
        </nav>
      </div>
      {open !== null && pictures.length > 0 && <Lightbox works={pictures} start={open} onClose={() => setOpen(null)} />}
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
    <article className="ny-work min-w-0 overflow-hidden rounded-2xl">
      {kind === 'video' ? <Film work={w} /> : kind === 'app' ? (
        <a href={w.app_url} target="_blank" rel="noopener noreferrer" aria-label={t(`Открыть сайт от ${w.model}`, `Open the site by ${w.model}`)}
          className="group relative block overflow-hidden bg-ny-paper focus-visible:-outline-offset-4">
          {img}
          <span className="absolute right-4 bottom-4 flex h-13 items-center gap-2 rounded-full bg-ny-gold px-6 text-[19px] font-bold text-ny-ink transition-transform group-hover:-translate-y-0.5">
            {t('Зайти на сайт', 'Go to the site')}<ArrowUpRight aria-hidden className="size-5" />
          </span>
        </a>
      ) : (
        <button type="button" onClick={onOpen} aria-label={t(`Открыть во весь экран: ${w.model}`, `Open full screen: ${w.model}`)}
          className="group relative block w-full cursor-zoom-in bg-ny-paper focus-visible:-outline-offset-4">
          {img}
          <span className="absolute right-4 bottom-4 flex size-10 items-center justify-center rounded-full bg-ny-ink/65 text-white transition-colors group-hover:bg-ny-ink">
            <Maximize2 aria-hidden className="size-5" />
          </span>
        </button>
      )}
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h3 className="ny2-display min-w-0 text-lg wrap-anywhere sm:text-xl">{w.model}</h3>
          <LikeButton work={w} onChange={onLike} />
        </div>
        {facts.length > 0 && <p className="mt-2 text-sm leading-relaxed wrap-anywhere opacity-75">{facts.join(' · ')}</p>}
        {w.note && <p className="mt-3 text-base wrap-anywhere whitespace-pre-wrap">{w.note}</p>}
      </div>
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
    <div className="relative bg-black">
      <video ref={ref} src={w.media!.url} poster={w.preview?.url} width={w.preview?.w || 1280} height={w.preview?.h || 720}
        preload="none" playsInline controls={started} aria-label={alt(w, t)} className="h-auto max-h-[80vh] w-full"
        onPlay={(e) => document.querySelectorAll('video').forEach((v) => v !== e.currentTarget && v.pause())} />
      {!started && (
        <button type="button" onClick={play} aria-label={t(`Смотреть: ${w.model}`, `Play: ${w.model}`)} className="group absolute inset-0 flex cursor-pointer items-end p-3 sm:p-5">
          {/* In the corner: in the middle it would cover the faces. */}
          <span className="flex size-14 sm:size-20 items-center justify-center rounded-full bg-ny-gold text-ny-ink transition-transform group-hover:scale-105"><Play aria-hidden className="ml-1 size-6 fill-current sm:size-9" /></span>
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
  const w = works[i % works.length]
  const step = (d: number) => setI((v) => (v + d + works.length) % works.length)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const round = 'flex size-11 cursor-pointer items-center justify-center rounded-full bg-ny-paper text-ny-ink'
  return (
    <dialog ref={ref} aria-label={alt(w, t)} onClose={onClose}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1) }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ny-ink text-ny-paper">
      <div className="flex h-full flex-col">
        <button type="button" tabIndex={-1} aria-hidden onClick={() => ref.current?.close()} className="flex min-h-0 flex-1 cursor-zoom-out focus-visible:outline-none items-center justify-center p-3 sm:p-6">
          <img key={w.id} src={(w.media ?? w.preview)?.url} alt={alt(w, t)} className="max-h-full max-w-full object-contain" />
        </button>
        <div className="flex items-center justify-between gap-4 px-4 pb-5 sm:px-8">
          <div aria-live="polite" className="min-w-0">
            <p className="truncate text-lg font-bold sm:text-2xl">{w.model}</p>
            {works.length > 1 && <p className="text-sm text-ny-paper/75 tnum">{i % works.length + 1} / {works.length}</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            {works.length > 1 && <>
              <button type="button" className={round} onClick={() => step(-1)} aria-label={t('Предыдущая', 'Previous')}><ArrowLeft /></button>
              <button type="button" className={round} onClick={() => step(1)} aria-label={t('Следующая', 'Next')}><ArrowRight /></button>
            </>}
            <button type="button" autoFocus className={round} onClick={() => ref.current?.close()} aria-label={t('Закрыть', 'Close')}><X /></button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

function Exit() {
  const t = useT()
  return (
    <footer className="bg-[#040532] text-white">
      <div className={cn(wrap, 'flex flex-wrap items-center justify-between gap-6 py-14 sm:py-20')}>
        <h2 className="ny2-display text-[clamp(1.7rem,4vw,4rem)]">{t('С Новым годом!', 'Happy New Year!')}</h2>
        <a href="https://t.me/artur_speaking" target="_blank" rel="noopener"
          className="ny-action bg-ny-gold text-ny-ink hover:bg-[#ffe698]">
          {/* Telegram's mark: lucide has no brand icons. */}
          <svg aria-hidden viewBox="0 0 24 24" className="size-7 fill-current"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" /></svg>
          {t('Мой канал', 'My channel')}
        </a>
      </div>
    </footer>
  )
}
