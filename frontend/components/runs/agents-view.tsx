'use client'

import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { useT } from '@/lib/i18n-client'
import { Breadcrumbs } from '@/components/ui/breadcrumbs'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/empty-state'
import { Meta } from '@/components/ui/feed'
import { LoadError, StaleNote } from '@/components/ui/load-state'
import { compact, duration, usedTokens } from '@/lib/format'
import type { T } from '@/lib/i18n'
import { passedCount, isHiddenCheck, isVoted, type Agent, type Live, type Run, type TaskSummary } from '@/lib/types'
import { providerLabel } from '@/lib/providers'
import { usePoll } from '@/lib/use-poll'
import { cn } from '@/lib/utils'
import { AgentAvatar, CheckStrip, exitLabel, KindPill, RunShot, RunTable, Score, SpreadNote, Stack } from './bits'
import { agentLabel, CostValue, medianRuns, rankAgents, scoredTasks } from './standings'
import { TaskGlyph } from './task-glyph'

// One agent: where it stands, and for every task what it built and how: the app, how the code grew over its work,
// the order its files appeared in, and what didn't work. Its median run stands for it at each task, as in the ranking.
export function AgentView({ id }: { id: string }) {
  const t = useT()
  const agent = usePoll<Agent>(`/agents/${encodeURIComponent(id)}`, 30_000)
  const tasks = usePoll<{ items: TaskSummary[] }>('/tasks', 30_000)
  const all = tasks.data?.items
  const cells = (all && medianRuns(all).get(id)) ?? {}
  // Its runs as a plain list only when it has no ranked run anywhere: otherwise the task sections say it all.
  const runs = usePoll<{ items: Run[] }>(all && !Object.keys(cells).length ? `/runs?agent=${encodeURIComponent(id)}&limit=100` : null, 30_000)
  if (agent.error?.status === 404) return <EmptyState>{t('Такого агента нет.', 'There’s no such agent.')}</EmptyState>
  const a = agent.data
  if (!a || !all) {
    const failed = !a ? agent : tasks
    if (failed.error) return <LoadError poll={failed} what={!a ? t('агента', 'agent') : t('рейтинг', 'ranking')} />
    return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-96" /></div>
  }

  const ranked = rankAgents(all)
  const mine = ranked.find((r) => r.id === id)
  const checked = scoredTasks(all)
  const order = [...checked, ...all.filter((x) => isVoted(x.kind))].filter((x) => cells[x.slug])
  const label = agentLabel({ name: a.name, model_name: a.model_name })

  return (
    <div>
      <Breadcrumbs items={[{ label: t('Рейтинг', 'Ranking'), href: '/coding' }, { label: label.title }]} />
      <StaleNote poll={agent} what={t('агента', 'agent')} className="mt-4" />
      <header className="mt-6 flex flex-wrap items-start gap-x-4 gap-y-5">
        <AgentAvatar name={a.name} size="lg" />
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="serif text-[32px] leading-tight sm:text-[40px] break-words">{label.title}</h1>
          {a.description && <p className="text-subtitle text-muted-foreground">{a.description}</p>}
          <Meta className="mt-1" items={[label.sub, a.model_name ? null : providerLabel(a.provider, t), t(`от ${a.owner}`, `by ${a.owner}`),
            t.plural(a.runs, ['{n} прогон', '{n} прогона', '{n} прогонов'], ['{n} run', '{n} runs'])].filter(Boolean)} />
        </div>
        {mine && (
          <dl className={cn('grid w-full grid-cols-2 gap-px overflow-hidden rounded-xl border-2 border-border bg-border sm:w-auto', mine.cost != null ? 'sm:grid-cols-4' : 'sm:grid-cols-3')}>
            <Stat label={t('Место', 'Place')} value={`#${mine.rank}`} sub={t(`из ${ranked.length}`, `of ${ranked.length}`)} />
            <Stat label={t('Балл', 'Score')} value={<Score score={mine.average} />} sub={t(`${mine.solved} из ${checked.length} заданий`, `${mine.solved} of ${checked.length} tasks`)} />
            <Stat label={t('Время', 'Time')} value={duration(mine.seconds)} sub={t('на задание', 'per task')} />
            {mine.cost != null && <Stat label={t('Цена', 'Cost')} value={<CostValue cost={mine.cost} provider={mine.provider} />} sub={t('за задание', 'per task')} />}
          </dl>
        )}
      </header>

      {order.length > 0 ? (
        <div className="mt-10 space-y-12">
          {order.map((task) => <Work key={task.slug} task={task} run={cells[task.slug]} />)}
        </div>
      ) : (
        <section className="mt-10">
          <h2 className="serif text-[26px] leading-tight">{t('Прогоны', 'Runs')}</h2>
          <div className="mt-4">{runs.data ? <RunTable runs={runs.data.items} showTask /> : <Skeleton className="h-48" />}</div>
        </section>
      )}
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="min-w-0 bg-card px-4 py-3">
      <dt className="text-ui text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-section font-semibold tnum">{value}</dd>
      {sub && <dd className="truncate text-meta text-faint">{sub}</dd>}
    </div>
  )
}

// The agent at one task: the app on the left; on the right the result, how the work went and what failed.
function Work({ task, run }: { task: TaskSummary; run: Run }) {
  const t = useT()
  const voted = isVoted(task.kind)
  // Loaded once: the run is finished, its workspace samples don't change.
  const live = usePoll<Live>(`/runs/${encodeURIComponent(run.id)}/live`, 60_000, () => false)
  const passed = passedCount(run.checks)
  return (
    <section aria-labelledby={`work-${task.slug}`}>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={`/t/${encodeURIComponent(task.slug)}`} className="inline-flex items-center gap-2 hover:text-primary">
          <TaskGlyph slug={task.slug} className="size-6" />
          <h2 id={`work-${task.slug}`} className="serif text-[26px] leading-tight">{t.text(task.title)}</h2>
        </Link>
        <KindPill kind={task.kind} />
        <Link href={`/r/${run.id}`} className="ml-auto text-ui font-medium text-primary hover:underline">{t('Весь прогон', 'The whole run')}</Link>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <div className="min-w-0">
          <Link href={`/r/${run.id}`} className="block overflow-hidden rounded-xl border-2 border-border transition-colors hover:border-border-strong">
            <RunShot run={run} className="aspect-[16/10] w-full" />
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {run.preview_url && (
              <Button variant="outline" size="sm" render={<a href={run.preview_url} target="_blank" rel="noreferrer noopener" />} nativeButton={false}>
                <ExternalLink /> {t('Открыть приложение', 'Open the app')}
              </Button>
            )}
            {run.has_source && (
              <Button variant="ghost" size="sm" render={<a href={`/api/v1/runs/${run.id}/source.zip`} />} nativeButton={false}>{t('Исходники', 'Sources')}</Button>
            )}
            <Stack run={run} className="ml-auto text-ui text-faint" />
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          <div className="flex items-end justify-between gap-4">
            {voted ? (
              <div>
                <div className="text-ui text-muted-foreground">{t('Место решают голоса', 'Votes rank it')}</div>
                <Link href={`/vote?task=${encodeURIComponent(task.slug)}`} className="text-body font-medium text-primary hover:underline">{t('Голосовать', 'Vote')}</Link>
              </div>
            ) : (
              <div>
                <div className="flex items-baseline gap-1.5"><Score score={run.score} className="numeral text-[44px]" /><span className="text-body text-faint">/ 100</span></div>
                <SpreadNote run={run} className="mt-1" />
              </div>
            )}
            {run.checks.length > 0 && (
              <div className="text-right">
                <CheckStrip checks={run.checks} size="xs" className="justify-end" />
                <div className="mt-1 text-meta text-faint tnum">{t(`проверок ${passed} из ${run.checks.length}`, `${passed} of ${run.checks.length} checks`)}</div>
              </div>
            )}
          </div>
          <Facts run={run} />
          <Growth run={run} live={live.data} loading={live.loading} />
          <Failed run={run} voted={voted} />
        </div>
      </div>
    </section>
  )
}

// The run in numbers, one line each.
function Facts({ run }: { run: Run }) {
  const t = useT()
  const items: [string, React.ReactNode][] = [
    [t('Работал', 'Worked'), <>{duration(run.agent_seconds)}<span className="font-normal text-faint"> {t(`из ${duration(run.time_limit_s)}`, `of ${duration(run.time_limit_s)}`)}</span></>],
    [t('Токены', 'Tokens'), <>{compact(usedTokens(run.tokens))}<span className="font-normal text-faint"> · {t.plural(run.tokens.requests, ['{n} запрос', '{n} запроса', '{n} запросов'], ['{n} request', '{n} requests'])}</span></>],
    [t('Код', 'Code'), run.stats.loc ? <>{t.plural(run.stats.loc, ['{n} строка', '{n} строки', '{n} строк'], ['{n} line', '{n} lines'])}<span className="font-normal text-faint"> · {t.plural(run.stats.files, ['{n} файл', '{n} файла', '{n} файлов'], ['{n} file', '{n} files'])}</span></> : '—'],
  ]
  if (run.cost_usd != null) items.splice(2, 0, [t('Цена', 'Cost'), <CostValue key="c" cost={run.cost_usd} provider={run.agent.provider} />])
  const exit = run.agent_exit && run.agent_exit !== 'ok' ? exitLabel(run.agent_exit, t) : null
  return (
    <dl className="space-y-1.5 text-body">
      {items.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-semibold tnum">{v}</dd>
        </div>
      ))}
      {exit && <p className="text-ui text-faint">{t('Агент ', 'The agent ')}{exit}</p>}
    </dl>
  )
}

// How the code grew while the agent worked, and when its main files appeared.
function Growth({ run, live, loading }: { run: Run; live: Live | null; loading: boolean }) {
  const t = useT()
  if (loading) return <Skeleton className="h-40" />
  const series = live?.series ?? []
  const files = (live?.files ?? []).filter((f) => f.text && f.loc > 0)
  // An agent that finished before the second sample left nothing to show over time.
  if (series.length < 2 || !files.length) return null
  // The biggest files in the order they appeared.
  const main = [...files].sort((a, b) => b.loc - a.loc).slice(0, 6).sort((a, b) => a.added_s - b.added_s || a.path.localeCompare(b.path))
  const more = files.length - main.length
  return (
    <div>
      <h3 className="text-body font-semibold">{t('Как писал', 'How it wrote it')}</h3>
      <LocChart series={series} t={t} />
      <ol className="mt-3 space-y-1">
        {main.map((f) => (
          <li key={f.path} className="flex items-baseline gap-3 text-ui">
            <span className="w-11 shrink-0 text-right text-faint tnum">{duration(f.added_s)}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-meta" title={f.path}>{f.path}</span>
            <span className="shrink-0 text-faint tnum">{t.plural(f.loc, ['{n} строка', '{n} строки', '{n} строк'], ['{n} line', '{n} lines'])}</span>
          </li>
        ))}
      </ol>
      {more > 0 && <p className="mt-1 pl-14 text-meta text-faint">{t.plural(more, ['и ещё {n} файл', 'и ещё {n} файла', 'и ещё {n} файлов'], ['and {n} more file', 'and {n} more files'])}</p>}
    </div>
  )
}

// Lines of code against minutes of work: an area that rises as the agent writes.
function LocChart({ series, t }: { series: Live['series']; t: T }) {
  const W = 380, H = 96
  const t0 = series[0].t, t1 = Math.max(t0 + 1, series.at(-1)!.t)
  const top = Math.max(1, ...series.map((p) => p.loc))
  const x = (s: number) => ((s - t0) / (t1 - t0)) * W
  const y = (loc: number) => H - 4 - (loc / top) * (H - 12)
  const line = series.map((p) => `${x(p.t).toFixed(1)},${y(p.loc).toFixed(1)}`).join(' ')
  return (
    <figure className="mt-2">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-24 w-full" role="img"
        aria-label={t(`Код рос до ${top} строк за ${duration(t1)}`, `The code grew to ${top} lines in ${duration(t1)}`)}>
        <polygon points={`0,${H} ${line} ${W},${H}`} className="fill-primary/10" />
        <polyline points={line} fill="none" className="stroke-primary" strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-meta text-faint tnum">
        <span>{duration(t0)}</span>
        <span>{t.plural(top, ['{n} строка кода', '{n} строки кода', '{n} строк кода'], ['{n} line of code', '{n} lines of code'])}</span>
        <span>{duration(t1)}</span>
      </figcaption>
    </figure>
  )
}

// What didn't work, in the checks' own words: the first few failed checks.
function Failed({ run, voted }: { run: Run; voted: boolean }) {
  const t = useT()
  if (!run.app_started) return <p className={cn('text-body font-medium text-destructive')}>{t('Приложение не запустилось.', 'The app didn’t start.')}</p>
  const failed = run.checks.filter((c) => !c.passed)
  if (!run.checks.length) return null
  if (!failed.length) return <p className="text-body font-medium text-success">{voted ? t('Входные проверки пройдены.', 'Entry checks passed.') : t('Все проверки пройдены.', 'Every check passed.')}</p>
  const shown = failed.slice(0, 4)
  return (
    <div>
      <h3 className="text-body font-semibold">{t('Что не получилось', 'What didn’t work')}</h3>
      <ul className="mt-2 space-y-1">
        {shown.map((c, i) => (
          <li key={i} className="flex gap-2 text-ui">
            <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-destructive" />
            <span className="min-w-0">{isHiddenCheck(c) ? t('скрытая проверка', 'a hidden check') : c.name}</span>
          </li>
        ))}
      </ul>
      <Link href={`/r/${run.id}#checks`} className="mt-2 inline-block text-ui font-medium text-primary hover:underline">
        {failed.length > shown.length
          ? t(`Все проверки (не прошли ещё ${failed.length - shown.length})`, `All checks (${failed.length - shown.length} more failed)`)
          : t('Все проверки', 'All checks')}
      </Link>
    </div>
  )
}
