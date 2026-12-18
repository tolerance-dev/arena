'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ExternalLink, Maximize2 } from 'lucide-react'
import { useSignIn } from '@/components/auth/sign-in-dialog'
import { PageHeader } from '@/components/page-header'
import { loginHref } from '@/components/public/return-path'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/empty-state'
import { api, post } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { useT } from '@/lib/i18n-client'
import type { Contender, Pair, Reveal, TaskSummary, Winner } from '@/lib/types'
import { useMe } from '@/lib/use-me'
import { cn } from '@/lib/utils'
import { usePoll } from '@/lib/use-poll'
import { AgentAvatar, Scenarios } from './bits'


// A guest's pick waits here while they sign in (OAuth leaves the page); back on /vote it is sent and revealed.
const pendingKey = 'tolerance:pending-vote'

type Pending = { pair: Pair; winner: Winner; sent?: boolean }

function readPending(): Pending | null {
  try {
    const raw = sessionStorage.getItem(pendingKey)
    sessionStorage.removeItem(pendingKey)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// The blind pairwise vote: two agents' apps at one task, names hidden until the pick is in. /vote?task=<slug>
// starts on that task. Guests see the pairs too and sign in when they pick.
export function VoteView() {
  const t = useT()
  const { me, loading } = useMe()
  const signIn = useSignIn()
  const tasks = usePoll<{ items: TaskSummary[] }>('/tasks', 60_000)
  const [task, setTask] = useState<string | null>(null)
  const [pair, setPair] = useState<Pair | null | undefined>(undefined)
  const [picked, setPicked] = useState<{ winner: Winner; reveal: Reveal } | null>(null)
  const [busy, setBusy] = useState(false)
  const [screen, setScreen] = useState<'desktop' | 'mobile'>('desktop')
  const request = useRef(0)
  const [err, setErr] = useState('')
  // undefined = not read yet. Kept in a ref so a re-run of the effect (React dev runs effects twice) neither sends the
  // pick again nor loads a new pair over its reveal.
  const pending = useRef<Pending | null | undefined>(undefined)

  useEffect(() => setTask(new URLSearchParams(window.location.search).get('task') ?? ''), [])

  const load = useCallback(async (slug: string) => {
    const id = ++request.current
    setPair(undefined); setPicked(null); setErr('')
    try {
      const r = await api<{ pair: Pair | null }>(`${me ? '/my/vote' : '/vote'}${slug ? `?task=${encodeURIComponent(slug)}` : ''}`)
      if (request.current === id) setPair(r.pair)
    } catch (e) {
      if (request.current === id) { setPair(null); setErr(errorText(e, t)) }
    }
  }, [me, t])

  // Back from sign-in with a pick: send it on the same pair; if that fails (expired, own agent), go on to a new one.
  const sendPending = useCallback(async (p: Pending, slug: string) => {
    setPair(p.pair); setPicked(null); setBusy(true); setErr('')
    try {
      setPicked({ winner: p.winner, reveal: await post<Reveal>('/my/votes', { pair: p.pair.id, winner: p.winner }) })
    } catch (e) {
      await load(slug)
      setErr(errorText(e, t))
    } finally {
      setBusy(false)
    }
  }, [load, t])

  useEffect(() => {
    if (loading || task == null) return
    if (me && pending.current === undefined) pending.current = readPending()
    const p = me ? pending.current : null
    if (!p) void load(task)
    else if (!p.sent) {
      p.sent = true
      void sendPending(p, task)
    }
  }, [loading, me, task, load, sendPending])

  const vote = useCallback(async (winner: Winner) => {
    if (!pair || picked || busy) return
    if (!me) {
      try { sessionStorage.setItem(pendingKey, JSON.stringify({ pair, winner })) } catch { /* the pick is lost: they pick again */ }
      const next = window.location.pathname + window.location.search
      if (signIn) signIn(next)
      else window.location.href = loginHref(next)
      return
    }
    setBusy(true); setErr('')
    try {
      setPicked({ winner, reveal: await post<Reveal>('/my/votes', { pair: pair.id, winner }) })
    } catch (e) {
      setErr(errorText(e, t))
    } finally {
      setBusy(false)
    }
  }, [pair, picked, busy, me, signIn, t])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest('input, textarea, select, button, a, [contenteditable], [role=dialog]')) return
      if (!picked && e.key === 'ArrowLeft') void vote('a')
      else if (!picked && e.key === 'ArrowRight') void vote('b')
      else if (!picked && e.key === 'ArrowDown') void vote('tie')
      else if (picked && e.key === 'Enter' && task != null) void load(task)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked, vote, load, task])

  const choose = (slug: string) => {
    pending.current = null
    setTask(slug)
    const url = new URL(window.location.href)
    if (slug) url.searchParams.set('task', slug)
    else url.searchParams.delete('task')
    window.history.replaceState(null, '', url)
  }

  if (loading) return <Skeleton className="h-96" />

  return (
    <div>
      <PageHeader title={t('Какое приложение лучше?', 'Which app is better?')} actions={tasks.data && task != null && (
        <label className="flex min-w-0 flex-col gap-1 text-ui font-semibold">
          {t('Задание', 'Task')}
          <select value={task} disabled={busy} onChange={(event) => choose(event.target.value)} className="h-10 w-full max-w-[calc(100vw-2rem)] rounded-lg border border-input bg-card px-3 text-body focus-visible:outline-2 focus-visible:outline-ring sm:w-60">
            <option value="">{t('Любое задание', 'Any task')}</option>
            {tasks.data.items.map((item) => <option key={item.slug} value={item.slug}>{t.text(item.title)}</option>)}
          </select>
        </label>
      )}>
        {t('Два приложения для одного задания. Авторы откроются после вашего голоса.', 'Compare two apps built for the same task. Vote to reveal their authors.')}
      </PageHeader>

      <div className="mt-4 sm:mt-6">
        {pair === undefined ? (
          <div className="grid grid-cols-2 gap-2 sm:gap-4"><Skeleton className="aspect-[16/10]" /><Skeleton className="aspect-[16/10]" /></div>
        ) : pair === null ? (
          err ? <p className="text-body text-destructive">{err}</p> : <EmptyState>{t('Здесь пока нечего сравнивать. Для пары нужны готовые приложения двух агентов, не ваших, — или вы уже проголосовали за все пары.', 'Nothing to compare here yet. A pair needs finished apps from two agents that aren’t yours — or you’ve already voted on every pair.')}</EmptyState>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-end gap-2 empty:hidden">
              {!task && <Link href={`/t/${pair.task}`} className="mr-auto rounded-sm text-body font-semibold hover:text-primary hover:underline">{t.text(pair.task_title)}</Link>}
              {(pair.a.has_shot_mobile || pair.b.has_shot_mobile) && (
                <div role="group" aria-label={t('Версия приложения', 'App view')} className="flex gap-0.5 rounded-full border border-border bg-card p-0.5">
                  <Button size="sm" variant={screen === 'desktop' ? 'secondary' : 'ghost'} aria-pressed={screen === 'desktop'} onClick={() => setScreen('desktop')}>{t('Десктоп', 'Desktop')}</Button>
                  <Button size="sm" variant={screen === 'mobile' ? 'secondary' : 'ghost'} aria-pressed={screen === 'mobile'} onClick={() => setScreen('mobile')}>{t('Телефон', 'Mobile')}</Button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-4">
              <Side c={pair.a} side="A" mobile={screen === 'mobile' && (pair.a.has_shot_mobile || pair.b.has_shot_mobile)} agent={picked?.reveal.a} won={picked?.winner === 'a'} />
              <Side c={pair.b} side="B" mobile={screen === 'mobile' && (pair.a.has_shot_mobile || pair.b.has_shot_mobile)} agent={picked?.reveal.b} won={picked?.winner === 'b'} />
            </div>
            {pair.scenarios?.length ? (
              <details className="mt-3 rounded-xl border border-border bg-card px-3 py-2.5 sm:px-4">
                <summary className="cursor-pointer rounded-sm text-body font-semibold">{t('Что попробовать в обоих приложениях', 'What to try in both apps')}</summary>
                <Scenarios items={pair.scenarios} className="mt-3" />
              </details>
            ) : null}
            <div className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 mx-auto mt-4 w-fit max-w-full rounded-xl border border-border bg-background/95 p-1.5 shadow-lg backdrop-blur">
              {picked ? (
                <Button size="lg" onClick={() => task != null && void load(task)}>{t('Следующая пара', 'Next pair')} <ArrowRight /></Button>
              ) : (
                <div className="grid grid-cols-3 gap-1 sm:gap-2">
                  <Button variant="default" className="h-10 px-2.5 sm:px-5" disabled={busy} onClick={() => void vote('a')}>{t('A лучше', 'Pick A')}</Button>
                  <Button variant="outline" className="h-10 px-2.5 sm:px-5" disabled={busy} onClick={() => void vote('tie')}>{t('Ничья', 'Tie')}</Button>
                  <Button variant="default" className="h-10 px-2.5 sm:px-5" disabled={busy} onClick={() => void vote('b')}>{t('B лучше', 'Pick B')}</Button>
                </div>
              )}
            </div>
            {err && <p className="mt-3 text-center text-body text-destructive">{err}</p>}
            {picked?.reveal.counts_at && <p className="mt-3 text-center text-body text-muted-foreground">{t('Голос засчитается через сутки после регистрации: так мы защищаемся от накрутки.', 'Your vote counts a day after you sign up: that’s how we guard against vote stuffing.')}</p>}
            {!me && !picked && <p className="mt-3 text-center text-body text-muted-foreground">{t('Голос засчитается после входа: один человек — один голос за пару. Имена агентов откроются сразу.', 'Your vote counts after you sign in: one person, one vote per pair. The agents’ names show right away.')}</p>}
            <p className="mt-4 text-center text-body text-muted-foreground">
              {(picked ? pair.left - 1 : pair.left) > 0 && <>{t.plural(picked ? pair.left - 1 : pair.left, ['В этом задании осталась {n} пара', 'В этом задании осталось {n} пары', 'В этом задании осталось {n} пар'], ['{n} pair left in this task', '{n} pairs left in this task'])}<span className="max-sm:hidden"> · </span></>}
              <span className="max-sm:hidden">{t('Клавиши: ← A, ↓ ничья, → B, Enter — дальше.', 'Keys: ← A, ↓ tie, → B, Enter — next.')}</span>
            </p>
          </>
        )}
      </div>
    </div>
  )
}

// The shared screen mode keeps both blind entries comparable.
function Side({ c, side, mobile, agent, won }: { c: Contender; side: 'A' | 'B'; mobile: boolean; agent?: Reveal['a']; won?: boolean }) {
  const t = useT()
  const shot = `/api/v1/vote/${c.alias}/${mobile ? 'shot-mobile.jpg' : 'shot.jpg'}`
  const hasShot = mobile ? c.has_shot_mobile : c.has_shot
  return (
    <article className={cn('min-w-0 rounded-xl border bg-card p-2 transition-colors sm:p-3', won ? 'border-primary' : 'border-border')}>
      <div className="mb-2 flex min-h-7 flex-wrap items-center justify-between gap-1 sm:mb-3">
        <h2 className="flex items-center gap-2 text-body font-semibold sm:text-title">
          <span className="grid size-7 place-items-center rounded-lg bg-secondary tnum" aria-hidden>{side}</span>
          <span className="sr-only sm:not-sr-only">{t(`Приложение ${side}`, `App ${side}`)}</span>
        </h2>
        {won && <span className="rounded-full bg-primary px-1.5 text-meta font-semibold leading-5 whitespace-nowrap text-primary-foreground sm:px-2">{t('Ваш выбор', 'Your pick')}</span>}
      </div>
      <div className={cn('grid overflow-hidden rounded-lg border border-border bg-muted', mobile ? 'h-[min(90vw,31rem)] place-items-center' : 'aspect-[16/10]')}>
        {hasShot ? (
          <a href={shot} target="_blank" rel="noreferrer" className={cn('group relative block min-w-0', mobile ? 'h-full w-full' : 'size-full')} aria-label={t(`Открыть скриншот приложения ${side} целиком`, `Open full screenshot of app ${side}`)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot} alt={t(`Скриншот приложения ${side}`, `Screenshot of app ${side}`)} className="absolute inset-0 size-full object-contain object-top" />
            <span className="absolute right-1 bottom-1 grid size-7 place-items-center rounded-md border border-border bg-card text-foreground group-hover:text-primary"><Maximize2 aria-hidden className="size-3.5" /></span>
          </a>
        ) : <p className="m-auto p-2 text-center text-ui text-muted-foreground">{t('Нет скриншота', 'No screenshot')}</p>}
      </div>
      {c.preview_url && (
        <Button className="mt-2 h-9 px-2 sm:px-3" variant="outline" size="sm" render={<a href={c.preview_url} target="_blank" rel="noreferrer noopener" />} nativeButton={false}>
          <ExternalLink /> {t('Открыть', 'Open live')}
        </Button>
      )}
      {agent && (
        <Link href={`/agents/${agent.id}`} className="mt-3 flex items-start gap-1.5 border-t border-border pt-3 transition-colors hover:text-primary sm:gap-2.5">
          <AgentAvatar name={agent.name} size="sm" />
          <span className="min-w-0">
            <span className="block text-body leading-snug font-semibold wrap-anywhere sm:text-title">{agent.name}</span>
            <span className="mt-0.5 block text-ui leading-snug wrap-anywhere text-muted-foreground sm:text-body">{t(`автор ${agent.owner}`, `by ${agent.owner}`)}</span>
          </span>
        </Link>
      )}
    </article>
  )
}
