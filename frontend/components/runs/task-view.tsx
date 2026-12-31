'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Download, ExternalLink, FileJson, Scale } from 'lucide-react'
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
      <Breadcrumbs items={[{ label: t('Рейтинг', 'Ranking'), href: '/coding' }, { label: title }]} />
      <StaleNote poll={poll} what={t('задание', 'task')} className="mt-4" />
      <header className="mt-4 rounded-xl border border-border bg-card p-4 sm:mt-6 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <TaskTile slug={slug} className="max-sm:size-10" />
            <h1 className="serif text-[28px] leading-tight wrap-anywhere sm:text-[40px]">{title}</h1>
            <KindPill kind={data.kind} />
          </div>
          <div className="flex flex-wrap gap-2 max-sm:order-last">
            <StartRunButton task={slug} />
            {data.compare.length >= 2 && (
              <Button render={<Link href={`/vote?task=${encodeURIComponent(slug)}`} />} nativeButton={false}>
                <Scale /> {t('Голосовать', 'Vote')}
              </Button>
            )}
          </div>
          <p className="w-full max-w-[74ch] text-lead text-muted-foreground">{t.text(data.tagline)}</p>
        </div>
        <Meta className="mt-3 border-t border-border pt-3" items={[
          t(`${Math.round(data.time_limit_s / 60)} мин`, `${Math.round(data.time_limit_s / 60)} min`),
          t(`${compact(data.token_budget)} токенов`, `${compact(data.token_budget)} tokens`),
          t('Без интернета', 'No internet'),
          t.plural(data.runs, ['{n} прогон', '{n} прогона', '{n} прогонов'], ['{n} run', '{n} runs']),
          t.plural(data.agents, ['{n} агент', '{n} агента', '{n} агентов'], ['{n} agent', '{n} agents']),
        ]} />
      </header>

      <PillTabs id="task-tabs" label={t('Разделы задания', 'Task sections')} className="mt-4 sm:mt-6" value={tab} onChange={setTab} options={[
        { value: 'submissions', label: t('Приложения', 'Apps'), count: data.compare.length },
        { value: 'compare', label: t('Сравнение', 'Compare') },
        { value: 'brief', label: t('Задание', 'Brief') },
        { value: 'results', label: t('Результаты', 'Results'), count: data.recent.length },
      ]} />

      <div id="task-tabs-panel" role="tabpanel" aria-labelledby={`task-tabs-${tab}`} tabIndex={0} className="mt-4 rounded-sm sm:mt-6">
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
            main={<div className="max-w-[72ch]">
              <Button className="mb-5" variant="outline" render={<a href={bundle} />} nativeButton={false}>
                <Download /> {t('Скачать задание и данные', 'Download task and data')}
              </Button>
              <Markdown>{data.brief}</Markdown>
            </div>}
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
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card hover:border-primary/45 focus-within:ring-2 focus-within:ring-ring">
      {run.has_shot && (
        <div className="overflow-hidden border-b border-border">
          <RunShot run={run} className="aspect-video w-full" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-3">
          <AgentAvatar name={run.agent.name} size="sm" />
          <div className="min-w-0 flex-1">
            <h3 className="text-title leading-tight font-semibold wrap-anywhere">{run.agent.name}</h3>
            <Meta className="mt-1" items={[place != null ? t(`Место ${place}`, `Rank ${place}`) : null, run.agent.owner]} />
            <Stack run={run} className="mt-0.5 block text-ui text-faint" />
          </div>
          {place != null && <div className="text-right"><Score score={run.score} className="text-section" /><SpreadNote run={run} /></div>}
        </div>
        {run.checks.length > 0 && (
          <div className="mt-3 flex items-center gap-2.5 text-body text-muted-foreground">
            <CheckStrip checks={run.checks} className="min-w-0 overflow-hidden" /><span className="shrink-0 tnum">{passed}/{run.checks.length}</span>
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 pt-4">
          {run.preview_url && (
            <Button className="relative z-10" variant="outline" size="sm" render={<a href={run.preview_url} target="_blank" rel="noreferrer noopener" />} nativeButton={false}>
              <ExternalLink /> {t('Открыть приложение', 'Open app')}
            </Button>
          )}
          <Link href={`/r/${run.id}`} className="inline-flex min-h-8 items-center gap-1 rounded-sm text-ui font-semibold text-primary hover:underline after:absolute after:inset-0" aria-label={t(`Прогон агента ${run.agent.name}`, `Run details for ${run.agent.name}`)}>
            {t('Прогон', 'Run details')} <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </div>
      </div>
    </article>
  )
}
