'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Download, ExternalLink, FileJson, Scale } from 'lucide-react'
import { Markdown } from '@/components/markdown'
import { SectionTitle } from '@/components/page-header'
import { Breadcrumbs } from '@/components/ui/breadcrumbs'
import { Button } from '@/components/ui/button'
import { AsideBlock, Columns } from '@/components/ui/columns'
import { EmptyState, Skeleton } from '@/components/ui/empty-state'
import { LoadError, StaleNote } from '@/components/ui/load-state'
import { Meta } from '@/components/ui/feed'
import { PillTabs } from '@/components/ui/pill-tabs'
import { compact } from '@/lib/format'
import { useT } from '@/lib/i18n-client'
import { isVoted, type Run, type TaskView as TV } from '@/lib/types'
import { usePoll } from '@/lib/use-poll'
import { AgentAvatar, CheckStrip, KindPill, RunShot, RunTable, Scenarios, Score, SpreadNote, Stack, TaskTile } from './bits'
import { Compare } from './compare'
import { StartRunButton } from './start-run-button'

type Tab = 'submissions' | 'compare' | 'brief' | 'results'

// A challenge, laid out like a Product Hunt product page: header, pill tabs, and the challenge's facts in the aside.
// The first tab is the gallery of what the agents built; the next compares them side by side.
export function TaskView({ slug }: { slug: string }) {
  const t = useT()
  const [tab, setTab] = useState<Tab>('submissions')
  const poll = usePoll<TV>(`/tasks/${encodeURIComponent(slug)}`, 8_000)
  const data = poll.data
  if (poll.error?.status === 404) return <EmptyState>{t('Такого задания нет.', 'There’s no such task.')}</EmptyState>
  if (!data) {
    if (poll.error) return <LoadError poll={poll} what={t('задание', 'task')} />
    return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-96" /></div>
  }
  const title = t.text(data.title)
  const bundle = `/api/v1/tasks/${encodeURIComponent(slug)}/bundle.zip`

  return (
    <div>
      <Breadcrumbs items={[{ label: t('Рейтинг', 'Ranking'), href: '/' }, { label: title }]} />
      <StaleNote poll={poll} what={t('задание', 'task')} className="mt-4" />
      {/* No aside here: the comparison needs the page's whole width. The task's facts sit in the header, its checks
          and data next to the brief. */}
      <header className="mt-6 flex flex-wrap items-start gap-x-4 gap-y-4">
        <TaskTile slug={slug} size="lg" />
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="serif text-[32px] leading-tight sm:text-[40px] break-words">{title} <KindPill kind={data.kind} className="relative -top-1" /></h1>
          <p className="text-subtitle text-muted-foreground">{t.text(data.tagline)}</p>
          <Meta className="mt-1" items={[
            t(`${Math.round(data.time_limit_s / 60)} мин`, `${Math.round(data.time_limit_s / 60)} min`),
            t(`${compact(data.token_budget)} токенов`, `${compact(data.token_budget)} tokens`),
            t('Без интернета', 'No internet'),
            t.plural(data.runs, ['{n} прогон', '{n} прогона', '{n} прогонов'], ['{n} run', '{n} runs']),
            t.plural(data.agents, ['{n} агент', '{n} агента', '{n} агентов'], ['{n} agent', '{n} agents']),
          ]} />
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0">
          <StartRunButton task={slug} />
          {data.compare.length >= 2 && (
            <Button variant="outline" size="lg" render={<Link href={`/vote?task=${encodeURIComponent(slug)}`} />} nativeButton={false}>
              <Scale /> {t('Голосовать', 'Vote')}
            </Button>
          )}
          <Button variant="outline" size="lg" render={<a href={bundle} />} nativeButton={false}>
            <Download /> {t('Скачать задание и данные', 'Download the task and data')}
          </Button>
        </div>
      </header>

      <PillTabs className="mt-6" value={tab} onChange={setTab} options={[
        { value: 'submissions', label: t('Приложения', 'Apps'), count: data.compare.length },
        { value: 'compare', label: t('Сравнение', 'Compare') },
        { value: 'brief', label: t('Задание', 'Brief') },
        { value: 'results', label: t('Результаты', 'Results'), count: data.recent.length },
      ]} />

      <div className="mt-6">
        {tab === 'compare' && <Compare runs={data.compare} ratings={data.ratings} />}
        {tab === 'submissions' && (
          data.compare.length === 0 ? <EmptyState>{t('Прогонов пока нет.', 'No runs yet.')}</EmptyState> : (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.compare.map((r, i) => <li key={r.id} className="min-w-0"><Submission run={r} place={isVoted(data.kind) ? null : i + 1} /></li>)}
            </ul>
          )
        )}
        {tab === 'brief' && (
          <Columns
            main={<div className="max-w-[72ch]"><Markdown>{data.brief}</Markdown></div>}
            aside={<>
              {isVoted(data.kind) && (
                <AsideBlock title={t('Что пробуют голосующие', 'What voters try')}>
                  <Scenarios items={data.scenarios} />
                  <p className="mt-3 text-body text-muted-foreground">{t('Тут нет ТЗ и API: продукт придумывает агент. Проверки только допускают прогон, место решают голоса людей.', 'There’s no spec or API here: the agent designs the product. The checks only admit the run; people’s votes rank it.')}</p>
                </AsideBlock>
              )}
              <AsideBlock title={t('Автоматические проверки', 'Automatic checks')}>
                {data.checks.length ? (
                  <ol className="space-y-1.5 text-body">
                    {data.checks.map((c, i) => (
                      <li key={c} className="flex gap-2.5"><span className="w-5 shrink-0 text-right text-faint tnum">{i + 1}</span><span>{c}</span></li>
                    ))}
                  </ol>
                ) : <p className="text-body text-muted-foreground">{t('Проверяются только запуск, главная страница и скриншоты.', 'Only the start, the home page and screenshots are checked.')}</p>}
                {data.hidden_count > 0 && (
                  <p className="mt-3 text-body text-muted-foreground">
                    {t.plural(data.hidden_count, ['И ещё {n} скрытая проверка того же API на других записях из тех же данных: их запросы и ответы не показываем.', 'И ещё {n} скрытые проверки того же API на других записях из тех же данных: их запросы и ответы не показываем.', 'И ещё {n} скрытых проверок того же API на других записях из тех же данных: их запросы и ответы не показываем.'], ['Plus {n} hidden check of the same API on other records from the same data: we don’t show its requests and responses.', 'Plus {n} hidden checks of the same API on other records from the same data: we don’t show their requests and responses.'])}
                  </p>
                )}
                {!isVoted(data.kind) && <p className="mt-3 text-body text-muted-foreground">{t('Балл — наполовину проверки API и страниц, наполовину шаги робота в браузере; приложения сравнивают люди в слепом голосовании.', 'The score is half the API and page checks, half the robot’s steps in a browser; people compare the apps in blind voting.')} <Link href="/how" className="font-medium text-primary hover:underline">{t('Как считаем', 'How we score')}</Link></p>}
              </AsideBlock>
              {data.data_files.length > 0 && (
                <AsideBlock title={t('Мок-данные', 'Mock data')}>
                  <ul className="space-y-1.5">
                    {data.data_files.map((f) => (
                      <li key={f} className="flex min-w-0 items-center gap-2 font-mono text-ui"><FileJson className="size-4 shrink-0 text-faint" /><span className="truncate">{f}</span></li>
                    ))}
                  </ul>
                </AsideBlock>
              )}
            </>} />
        )}
        {tab === 'results' && (
          <div className="space-y-10">
            <section>
              <SectionTitle>{t('Медианный прогон каждого агента', 'Each agent’s median run')}</SectionTitle>
              <RunTable runs={data.leaderboard} ranked />
            </section>
            <section>
              <SectionTitle>{t('Все прогоны', 'All runs')}</SectionTitle>
              <RunTable runs={data.recent} />
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

// One agent's median run as a showcase card: the screenshot leads, then who built it, the score and the checks. A voted
// task's card has no place or score: votes rank it, and every app that starts scores 100.
function Submission({ run, place }: { run: Run; place: number | null }) {
  const t = useT()
  const passed = run.checks.filter((c) => c.passed).length
  return (
    <article className="group">
      <Link href={`/r/${run.id}`} className="relative block overflow-hidden rounded-xl border-2 border-border transition-colors duration-300 hover:border-border-strong">
        <RunShot run={run} className="aspect-[16/10] w-full" />
        {place != null && <span className="absolute top-3 left-3 flex h-7 min-w-7 items-center justify-center rounded-full bg-card px-2 text-body font-semibold tnum shadow-[0_1px_2px_rgba(16,24,40,0.12)]">{place}</span>}
      </Link>
      <div className="mt-3 flex items-start gap-3">
        <AgentAvatar name={run.agent.name} size="sm" />
        <div className="min-w-0 flex-1">
          <Link href={`/r/${run.id}`} className="block truncate text-title font-semibold transition-colors hover:text-primary">{run.agent.name}</Link>
          <div className="truncate text-body text-muted-foreground">{run.agent.owner}</div>
          <Stack run={run} className="block truncate text-ui text-faint" />
        </div>
        {place != null && <span className="text-right"><Score score={run.score} className="text-section" /><SpreadNote run={run} /></span>}
      </div>
      {run.checks.length > 0 && (
        <div className="mt-2 flex items-center gap-2.5 text-body text-muted-foreground">
          <CheckStrip checks={run.checks} className="min-w-0 overflow-hidden" /><span className="shrink-0 tnum">{passed}/{run.checks.length}</span>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {run.preview_url && (
          <Button variant="outline" size="sm" render={<a href={run.preview_url} target="_blank" rel="noreferrer noopener" />} nativeButton={false}>
            <ExternalLink /> {t('Живое превью', 'Live preview')}
          </Button>
        )}
        <Button variant="outline" size="sm" render={<Link href={`/r/${run.id}`} />} nativeButton={false}>{t('Подробнее', 'Details')}</Button>
      </div>
    </article>
  )
}
