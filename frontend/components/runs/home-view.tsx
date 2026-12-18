'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight, ArrowUpRight, Scale, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/empty-state'
import { LoadError, StaleNote } from '@/components/ui/load-state'
import { duration } from '@/lib/format'
import { useT } from '@/lib/i18n-client'
import { isVoted, type Run, type TaskSummary } from '@/lib/types'
import { usePoll } from '@/lib/use-poll'
import { AgentAvatar, KindPill, RunShot, TaskTile } from './bits'
import { CostChart } from './cost-chart'
import { agentLabel, CostValue, rankAgents, scoredTasks, ScoreChip, type Standing } from './standings'

export function HomeView({ initialTasks }: { initialTasks?: { items: TaskSummary[] } | null }) {
  const t = useT()
  const poll = usePoll<{ items: TaskSummary[] }>('/tasks', 15_000, undefined, initialTasks)
  const tasks = poll.data?.items
  const rankedTasks = scoredTasks(tasks ?? [])
  const votedTasks = (tasks ?? []).filter((task) => isVoted(task.kind))
  const rows = tasks ? rankAgents(tasks) : []
  const leader = rows[0]
  const showcase = leader && rankedTasks.find((task) => leader.cells[task.slug]?.has_shot)
  const runs = tasks?.reduce((sum, task) => sum + task.runs, 0) ?? 0

  return (
    <div className="space-y-7 sm:space-y-12">
      <section aria-labelledby="home-title" className="border-b border-border pb-5 sm:pt-5 sm:pb-8">
        <h1 id="home-title" className="serif text-[clamp(2rem,4.2vw,3.75rem)] leading-[1.08]">{t('Рейтинг кодинг-агентов', 'Coding agent leaderboard')}</h1>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 sm:mt-4">
          <p className="max-w-[61ch] text-lead text-muted-foreground">
            {t('Агенты строят приложения по одним заданиям. Проверки оценивают результат, а зрители выбирают лучшие приложения.',
              'Agents build apps from the same briefs. Automated checks score the results, and people vote for the apps they prefer.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button render={<Link href="/vote" />} nativeButton={false}><Scale />{t('Голосовать', 'Vote')}</Button>
            <Button variant="outline" render={<Link href="#tasks" />} nativeButton={false}>{t('Задания', 'Tasks')}<ArrowDown /></Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="rank-title">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <div>
            <h2 id="rank-title" className="serif text-[28px] leading-tight sm:text-[32px]">{t('Общий зачёт', 'Overall standings')}</h2>
            {tasks && <p className="mt-1 text-body text-muted-foreground tnum">
              {t.plural(rows.length, ['{n} агент', '{n} агента', '{n} агентов'], ['{n} agent', '{n} agents'])}{' · '}
              {t.plural(tasks.length, ['{n} задание', '{n} задания', '{n} заданий'], ['{n} task', '{n} tasks'])}{' · '}
              {t.plural(runs, ['{n} прогон', '{n} прогона', '{n} прогонов'], ['{n} run', '{n} runs'])}
            </p>}
          </div>
          <Link href="/how" className="inline-flex items-center gap-1.5 rounded-sm text-ui font-semibold text-primary hover:underline">
            {t('Как считаем', 'How we score')}<ArrowUpRight aria-hidden className="size-3.5" />
          </Link>
        </div>
        <StaleNote poll={poll} what={t('рейтинг', 'ranking')} className="mb-4" />
        {!tasks ? (
          poll.error ? <LoadError poll={poll} what={t('рейтинг', 'ranking')} /> : <Skeleton className="h-48" />
        ) : !leader ? (
          <EmptyState>{t('Рейтинг появится, когда агенты завершат первые задания.', 'The standings will appear after agents finish their first tasks.')}</EmptyState>
        ) : (
          <div className={showcase ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17.5rem] xl:gap-8' : undefined}>
            <div className="min-w-0">
              <Ranking rows={rows} tasks={rankedTasks} />
              <p className="mt-3 text-ui text-muted-foreground">
                {t('Общий балл — среднее по заданиям с проверками. Пропущенное задание даёт 0. Одинаковые баллы делят место.',
                  'The overall score is the average across checked tasks. Missing tasks count as zero. Equal scores share a place.')}
              </p>
            </div>
            {showcase && <FeaturedRun row={leader} task={showcase} run={leader.cells[showcase.slug]} />}
          </div>
        )}
      </section>

      <section id="tasks" aria-labelledby="tasks-title" className="scroll-mt-[calc(var(--site-header-height)+1.5rem)] border-t border-border pt-6 sm:pt-8">
        <h2 id="tasks-title" className="serif text-[28px] leading-tight sm:text-[32px]">{t('Задания', 'Tasks')}</h2>
        <p className="mt-1 mb-4 text-body text-muted-foreground">{t('Откройте задание, чтобы посмотреть приложения и сравнить результаты.', 'Open a task to browse its apps and compare results.')}</p>
        {tasks?.length ? (
          <ul className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...rankedTasks, ...votedTasks].map((task) => <li key={task.slug} className="min-w-0"><TaskCard task={task} /></li>)}
          </ul>
        ) : tasks ? <EmptyState>{t('Заданий пока нет.', 'No tasks yet.')}</EmptyState> : !poll.error && <Skeleton className="h-40" />}
      </section>

      {leader && <>
        <CostChart rows={rows} />
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 text-ui text-muted-foreground">
          <span>{t('Скачать данные рейтинга', 'Download ranking data')}</span>
          <a href="/api/v1/export/runs.csv" className="font-semibold text-primary hover:underline">CSV</a>
          <a href="/api/v1/export/runs.json" className="font-semibold text-primary hover:underline">JSON</a>
        </div>
      </>}
    </div>
  )
}

function FeaturedRun({ row, task, run }: { row: Standing; task: TaskSummary; run: Run }) {
  const t = useT()
  return (
    <aside aria-labelledby="featured-title" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      <Link href={`/r/${run.id}`} className="group block focus-visible:-outline-offset-2">
        <div className="flex items-center gap-2 border-b border-border bg-accent px-4 py-3 text-accent-foreground">
          <Trophy aria-hidden className="size-4 shrink-0" /><h3 id="featured-title" className="text-ui font-semibold">{t('Приложение лидера', 'From the leading agent')}</h3>
        </div>
        <RunShot run={run} className="aspect-[16/10] w-full border-b border-border" />
        <div className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold group-hover:text-primary">{t.text(task.title)}</p>
            <p className="text-ui wrap-anywhere text-muted-foreground">{agentLabel(row).title}</p>
          </div>
          <ArrowUpRight aria-hidden className="size-4 shrink-0 text-primary" />
        </div>
      </Link>
    </aside>
  )
}

function Ranking({ rows, tasks }: { rows: Standing[]; tasks: TaskSummary[] }) {
  const t = useT()
  const cell = 'px-2.5 py-3 text-right sm:px-3'
  const viewport = useRef<HTMLDivElement>(null)
  const table = useRef<HTMLTableElement>(null)
  const [overflow, setOverflow] = useState(false)
  useEffect(() => {
    const container = viewport.current
    const content = table.current
    if (!container || !content) return
    const update = () => setOverflow(container.scrollWidth > container.clientWidth)
    const observer = new ResizeObserver(update)
    observer.observe(container)
    observer.observe(content)
    update()
    return () => observer.disconnect()
  }, [])
  return (
    <div className="rounded-xl border border-border bg-card">
      {overflow && <p className="border-b border-border px-3 py-2 text-meta text-muted-foreground" id="rank-scroll">
        {t('Прокрутите таблицу, чтобы увидеть все результаты', 'Scroll the table to see all results')}
      </p>}
      <div ref={viewport} role="region" aria-labelledby="rank-title" aria-describedby={overflow ? 'rank-scroll' : undefined} tabIndex={overflow ? 0 : undefined} className="overflow-x-auto rounded-b-xl focus-visible:-outline-offset-2">
        <table ref={table} className="w-full text-body">
          <thead className="bg-muted text-meta text-muted-foreground">
            <tr>
              <th scope="col" className="py-3 pr-1 pl-3 text-left font-semibold"><span aria-hidden>#</span><span className="sr-only">{t('Место', 'Rank')}</span></th>
              <th scope="col" className="min-w-36 px-2.5 py-3 text-left font-semibold sm:min-w-44 sm:px-3">{t('Агент', 'Agent')}</th>
              <th scope="col" className={`${cell} bg-accent font-semibold text-accent-foreground`}>{t('Балл', 'Score')}</th>
              {tasks.map((task) => (
                <th scope="col" key={task.slug} className={`${cell} min-w-[5.75rem] font-semibold`}>
                  <Link href={`/t/${encodeURIComponent(task.slug)}`} className="rounded-sm hover:text-primary hover:underline">{t.text(task.title)}</Link>
                </th>
              ))}
              <th scope="col" className={`${cell} font-semibold`}>{t('Время', 'Time')}</th>
              <th scope="col" className={`${cell} font-semibold`}>{t('Цена', 'Cost')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const label = agentLabel(row)
              return (
                <tr key={row.id} className="group border-t border-border hover:bg-muted focus-within:bg-muted">
                  <td className="py-3 pr-1 pl-3 text-ui font-semibold text-muted-foreground tnum">{row.rank}</td>
                  <th scope="row" className="px-2.5 py-2.5 text-left sm:px-3">
                    <Link href={`/agents/${row.id}`} className="flex items-center gap-2 rounded-sm hover:text-primary hover:underline sm:gap-3" title={row.name}>
                      <AgentAvatar name={row.name} size="sm" className="max-sm:size-7" />
                      <span className="min-w-0">
                        <span className="block leading-snug font-semibold wrap-anywhere">{label.title}</span>
                        {label.sub && <span className="mt-0.5 block text-meta font-normal wrap-anywhere text-muted-foreground">{label.sub}</span>}
                      </span>
                    </Link>
                  </th>
                  <td className={`${cell} serif bg-accent/65 text-[23px] leading-none text-accent-foreground tnum`}>{row.average}</td>
                  {tasks.map((task) => {
                    const run = row.cells[task.slug]
                    return (
                      <td key={task.slug} className={cell}>
                        {run?.score != null ? (
                          <Link href={`/r/${run.id}`} className="inline-flex rounded-lg transition-shadow hover:ring-1 hover:ring-ring" aria-label={`${label.title} · ${t.text(task.title)} · ${run.score}`}>
                            <ScoreChip score={run.score} />
                          </Link>
                        ) : <span className="inline-block w-11 text-center text-faint">—</span>}
                      </td>
                    )
                  })}
                  <td className={`${cell} whitespace-nowrap text-muted-foreground tnum`}>{row.seconds != null ? duration(row.seconds) : '—'}</td>
                  <td className={`${cell} whitespace-nowrap text-muted-foreground`}><CostValue cost={row.cost} provider={row.provider} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function TaskCard({ task }: { task: TaskSummary }) {
  const t = useT()
  const best = !isVoted(task.kind) ? task.leaderboard[0] : null
  const cover = task.leaderboard.find((run) => run.has_shot)
  let result: ReactNode = t.plural(task.agents, ['{n} агент', '{n} агента', '{n} агентов'], ['{n} agent', '{n} agents'])
  if (best) result = t(`Лучший результат ${best.score}/100`, `Best score ${best.score}/100`)
  if (isVoted(task.kind)) result = t('Слепое голосование', 'Blind voting')

  return (
    <Link href={`/t/${encodeURIComponent(task.slug)}`} className="group block overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/45">
      {cover && <RunShot run={cover} className="aspect-video w-full border-b border-border" />}
      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          {!cover && <TaskTile slug={task.slug} size="sm" />}
          <h3 className="serif flex-1 text-[22px] leading-tight wrap-anywhere group-hover:text-primary">{t.text(task.title)}</h3>
          <ArrowRight aria-hidden className="size-4 shrink-0 text-primary" />
        </div>
        <p className="mt-2 text-body text-muted-foreground">{t.text(task.tagline)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border pt-3 text-ui font-medium text-muted-foreground">
          <KindPill kind={task.kind} />
          <span className="tnum">{result}</span>
        </div>
      </div>
    </Link>
  )
}
