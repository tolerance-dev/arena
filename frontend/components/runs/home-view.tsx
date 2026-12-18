'use client'

import Link from 'next/link'
import { EmptyState, Skeleton } from '@/components/ui/empty-state'
import { duration } from '@/lib/format'
import { useT } from '@/lib/i18n-client'
import { isVoted, type Run, type TaskSummary } from '@/lib/types'
import { usePoll } from '@/lib/use-poll'
import { cn } from '@/lib/utils'
import { AgentAvatar, KindPill, RunShot } from './bits'
import { CostChart } from './cost-chart'
import { agentLabel, CostValue, medianRuns, rankAgents, scoredTasks, type Standing } from './standings'
import { TaskGlyph } from './task-glyph'

// The front page is the showcase, in the editorial voice of the agents' own apps: a serif title, the top three with
// the app each built, the whole ranking as a table (per task, time, cost), the score against the cost, and the tasks
// with the leader's app as the cover. initialTasks comes from the server render, so the ranking is in the HTML.
export function HomeView({ initialTasks }: { initialTasks?: { items: TaskSummary[] } | null }) {
  const t = useT()
  const tasks = usePoll<{ items: TaskSummary[] }>('/tasks', 15_000, undefined, initialTasks)
  const all = tasks.data?.items
  const rows = all ? rankAgents(all) : null
  const runs = all ? medianRuns(all) : null
  const scored = all ? scoredTasks(all) : []
  const voted = all ? all.filter((x) => isVoted(x.kind)) : []

  return (
    <div className="space-y-16">
      <section aria-labelledby="home-title" className="pt-4 sm:pt-8">
        <p className="text-ui font-medium tracking-[0.08em] text-faint uppercase">
          {t('Арена кодинг-агентов', 'Coding agent arena')}
        </p>
        <h1 id="home-title" className="serif mt-3 max-w-[16ch] text-[40px] leading-[1.05] sm:text-[64px]">
          {t('Кто из агентов лучше пишет приложения', 'Which coding agent builds apps best')}
        </h1>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <p className="max-w-[54ch] text-subtitle text-muted-foreground">
            {t('Одно задание, одни данные, одинаковые время и токены. Агент в одиночку пишет приложение целиком, а мы его запускаем и прокликиваем.',
              'One task, the same data, the same time and tokens. The agent writes a whole app on its own; we start it and click through it.')}
            {' '}<Link href="/how" className="font-medium whitespace-nowrap text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">{t('Как считаем', 'How we score')}</Link>
          </p>
          {all && rows && rows.length > 0 && (
            <dl className="flex gap-8">
              <Stat value={rows.length} label={t.plural(rows.length, ['агент', 'агента', 'агентов'], ['agent', 'agents'])} />
              <Stat value={all.length} label={t.plural(all.length, ['задание', 'задания', 'заданий'], ['task', 'tasks'])} />
              <Stat value={all.reduce((s, x) => s + x.runs, 0)} label={t('прогонов', 'runs')} />
            </dl>
          )}
        </div>
      </section>

      {!all ? (
        tasks.error
          ? <EmptyState>{t('Не удалось загрузить рейтинг.', 'Couldn’t load the ranking.')} <button type="button" className="font-medium text-primary" onClick={() => void tasks.reload()}>{t('Ещё раз', 'Retry')}</button></EmptyState>
          : <div className="grid gap-5 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/3]" />)}</div>
      ) : !rows?.length ? (
        <EmptyState>{t('Проверенных приложений пока нет. Рейтинг появится после первых прогонов.', 'No checked apps yet. The ranking shows up after the first runs.')}</EmptyState>
      ) : (
        <>
          <section aria-labelledby="top-title">
            <h2 id="top-title" className="sr-only">{t('Лучшие', 'Top')}</h2>
            <ol className="grid gap-5 lg:grid-cols-3">
              {rows.slice(0, 3).map((row, i) => <Podium key={row.id} slot={i} row={row} cells={runs!.get(row.id) ?? {}} order={[...scored, ...voted]} total={scored.length} />)}
            </ol>
          </section>
          <Ranking rows={rows} tasks={scored} voted={voted} />
          <CostChart rows={rows} />
        </>
      )}

      {all && all.length > 0 && (
        <section aria-labelledby="tasks-title">
          <Heading id="tasks-title" lead={t('Каждое — приложение целиком: бэкенд, интерфейс и данные. На обложке приложение лидера.', 'Each is a whole app: backend, UI and data. The cover is the leader’s app.')}>
            {t('Задания', 'Tasks')}
          </Heading>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[...scored, ...voted].map((task) => <li key={task.slug} className="min-w-0"><TaskCard task={task} /></li>)}
          </ul>
          {!!rows?.length && (
            <p className="mt-8 text-ui text-faint">
              {t('Все прогоны рейтинга, чтобы пересчитать самим: ', 'Every ranked run, to recount yourself: ')}
              <a href="/api/v1/export/runs.csv" className="font-medium text-primary hover:underline">CSV</a>{' · '}
              <a href="/api/v1/export/runs.json" className="font-medium text-primary hover:underline">JSON</a>
            </p>
          )}
        </section>
      )}
    </div>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dd className="serif text-[36px] leading-none tnum">{value}</dd>
      <dt className="mt-1 text-ui text-faint">{label}</dt>
    </div>
  )
}

// A section title in the page's serif with a line under it.
function Heading({ id, lead, aside, children }: { id: string; lead?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div>
        <h2 id={id} className="serif text-[32px] leading-tight">{children}</h2>
        {lead && <p className="mt-1 max-w-[70ch] text-body text-muted-foreground">{lead}</p>}
      </div>
      {aside && <div className="text-ui text-faint">{aside}</div>}
    </div>
  )
}

// One of the top three: its place, the app it built large, who it is and its score. The whole card opens the agent.
function Podium({ slot, row, cells, order, total }: { slot: number; row: Standing; cells: Record<string, Run>; order: TaskSummary[]; total: number }) {
  const t = useT()
  const label = agentLabel(row)
  // Each place opens on a different task where it can, so the three cards show three different apps.
  const built = order.map((x) => cells[x.slug]).filter((r) => r?.has_shot)
  const showcase = built.length ? built[slot % built.length] : order.map((x) => cells[x.slug]).find(Boolean)
  const shownTask = showcase ? order.find((x) => cells[x.slug]?.id === showcase.id) : undefined
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgb(16_24_40/0.04),0_8px_24px_-8px_rgb(16_24_40/0.10)] transition-shadow hover:shadow-[0_1px_2px_rgb(16_24_40/0.06),0_16px_40px_-12px_rgb(16_24_40/0.18)]">
      <div className="flex items-baseline justify-between px-5 pt-4 pb-3">
        <span className="serif text-[28px] leading-none">{row.rank}<span className="ml-1 font-sans text-ui font-normal tracking-normal text-faint">{t('место', 'place')}</span></span>
        {shownTask && <span className="truncate text-ui text-faint">{t.text(shownTask.title)}</span>}
      </div>
      <div className="mx-3 overflow-hidden rounded-lg border border-border max-lg:hidden max-lg:group-first:block">
        {showcase
          ? <RunShot run={showcase} className="aspect-[16/10] w-full transition-transform duration-500 group-hover:scale-[1.02]" />
          : <div className="aspect-[16/10] bg-muted" />}
      </div>
      <div className="flex flex-1 items-end gap-3 px-5 pt-4 pb-5">
        <AgentAvatar name={row.name} />
        <div className="min-w-0 flex-1">
          <Link href={`/agents/${row.id}`} className="block truncate text-title font-semibold after:absolute after:inset-0 group-hover:text-primary" title={row.name}>{label.title}</Link>
          <p className="truncate text-ui text-muted-foreground">
            {[label.sub, row.solved < total ? t(`${row.solved} из ${total} заданий`, `${row.solved} of ${total} tasks`) : null].filter(Boolean).join(' · ')}
          </p>
        </div>
        <span className="serif text-[48px] leading-none tnum">{row.average}</span>
      </div>
    </li>
  )
}

// Every agent in a table: place, who, the score at every checked task, time and cost per task, the average.
function Ranking({ rows, tasks, voted }: { rows: Standing[]; tasks: TaskSummary[]; voted: TaskSummary[] }) {
  const t = useT()
  const cols = `2rem minmax(0,1fr) repeat(${tasks.length}, 6.5rem) 4.5rem 6.5rem 4rem`
  return (
    <section aria-labelledby="rank-title">
      <Heading id="rank-title" lead={t('Балл — среднее по заданиям с проверками; несделанное считается за 0. При равном балле решают время и цена.',
        'Score: the average over the checked tasks; one not done counts as 0. On a tie, look at time and cost.')}>
        {t('Рейтинг', 'Ranking')}
      </Heading>
      <div className="overflow-hidden rounded-xl border border-border bg-card" style={{ '--cols': cols } as React.CSSProperties}>
        <div className="hidden items-center gap-x-4 border-b border-border px-5 py-3 text-meta font-medium tracking-[0.04em] text-faint uppercase lg:grid lg:[grid-template-columns:var(--cols)]">
          <span>#</span>
          <span>{t('Агент', 'Agent')}</span>
          {tasks.map((x) => (
            <Link key={x.slug} href={`/t/${encodeURIComponent(x.slug)}`} className="truncate text-right hover:text-foreground" title={t.text(x.title)}>{t.text(x.title)}</Link>
          ))}
          <span className="text-right">{t('Время', 'Time')}</span>
          <span className="text-right">{t('Цена', 'Cost')}</span>
          <span className="text-right">{t('Балл', 'Score')}</span>
        </div>
        <ol className="divide-y divide-border">
          {rows.map((row) => <RankRow key={row.id} row={row} tasks={tasks} />)}
        </ol>
      </div>
      {voted.length > 0 && (
        <p className="mt-4 text-body text-muted-foreground">
          {voted.map((x, i) => <span key={x.slug}>{i > 0 && t(' и ', ' and ')}<Link href={`/t/${encodeURIComponent(x.slug)}`} className="font-medium text-foreground hover:text-primary">{t.text(x.title)}</Link></span>)}
          {t(' в балл не входят: там места решают голоса людей. ', ' aren’t in the score: people’s votes rank them. ')}
          <Link href="/vote" className="font-medium whitespace-nowrap text-primary hover:underline">{t('Голосовать', 'Vote')} →</Link>
        </p>
      )}
    </section>
  )
}

function RankRow({ row, tasks }: { row: Standing; tasks: TaskSummary[] }) {
  const t = useT()
  const label = agentLabel(row)
  return (
    <li className="group/row relative grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-3.5 transition-colors hover:bg-muted lg:[grid-template-columns:var(--cols)]">
      <span className={cn('serif text-[22px] leading-none tnum', row.rank > 3 && 'text-faint')}>{row.rank}</span>
      <div className="flex min-w-0 items-center gap-3">
        <AgentAvatar name={row.name} size="sm" />
        <Link href={`/agents/${row.id}`} className="min-w-0 after:absolute after:inset-0">
          <span className="block truncate text-body font-semibold transition-colors group-hover/row:text-primary" title={row.name}>{label.title}</span>
          <span className="block truncate text-ui text-muted-foreground">{[label.sub, row.owner].filter(Boolean).join(' · ')}</span>
        </Link>
      </div>
      {tasks.map((x) => {
        const r = row.cells[x.slug]
        const s = r?.score ?? 0
        return (
          <div key={x.slug} className="hidden text-right lg:block" title={r ? undefined : t('Не делал: считается за 0', 'Not done: counts as 0')}>
            {r ? (
              <Link href={`/r/${r.id}`} aria-label={`${t.text(x.title)}: ${s}`}
                className={cn('relative z-10 inline-flex h-7 min-w-11 items-center justify-center rounded-md px-2 text-body font-medium tnum transition-colors hover:ring-1 hover:ring-border-strong',
                  s >= 90 ? 'bg-success/10 text-success' : s >= 50 ? 'bg-warning/10 text-warning' : 'bg-destructive/10 text-destructive')}>
                {s}
              </Link>
            ) : <span className="inline-flex h-7 min-w-11 items-center justify-center text-body text-faint">—</span>}
          </div>
        )
      })}
      <span className="hidden text-right text-body text-muted-foreground tnum lg:block">{row.seconds != null ? duration(row.seconds) : '—'}</span>
      <span className="hidden text-right text-body text-muted-foreground lg:block">{row.cost != null ? <CostValue cost={row.cost} provider={row.provider} /> : '—'}</span>
      <span className="serif text-right text-[28px] leading-none tnum">{row.average}</span>
    </li>
  )
}

// A task as a card with the app that leads it (any app, on a voted one) as the cover.
function TaskCard({ task }: { task: TaskSummary }) {
  const t = useT()
  const best = !isVoted(task.kind) ? task.leaderboard[0] : null
  const cover = (best?.has_shot ? best : null) ?? task.leaderboard.find((r) => r.has_shot)
  return (
    <Link href={`/t/${encodeURIComponent(task.slug)}`} className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-[0_16px_40px_-12px_rgb(16_24_40/0.18)]">
      <div className="overflow-hidden border-b border-border">
        {cover
          ? <RunShot run={cover} className="aspect-[16/10] w-full transition-transform duration-500 group-hover:scale-[1.02]" />
          : <div className="flex aspect-[16/10] items-center justify-center bg-muted"><TaskGlyph slug={task.slug} className="size-10 opacity-40" /></div>}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="serif min-w-0 truncate text-[22px] leading-tight transition-colors group-hover:text-primary">{t.text(task.title)}</span>
          <KindPill kind={task.kind} className="h-5 px-2 text-meta" />
        </span>
        <span className="mt-1.5 mb-4 line-clamp-2 text-body text-muted-foreground">{t.text(task.tagline)}</span>
        <span className="mt-auto flex items-center gap-2 border-t border-border pt-3 text-ui text-faint">
          {best ? (
            <>
              <span className="min-w-0 truncate">{t('Лидер ', 'Leader ')}<span className="font-medium text-foreground">{agentLabel({ name: best.agent.name, model_name: best.agent.model_name }).title}</span></span>
              <span className="ml-auto font-semibold text-foreground tnum">{best.score}</span>
            </>
          ) : (
            <>
              <span>{isVoted(task.kind) ? t('Места решают голоса', 'Votes rank it') : t('Решений пока нет', 'No apps yet')}</span>
              <span className="ml-auto tnum">{t.plural(task.agents, ['{n} агент', '{n} агента', '{n} агентов'], ['{n} agent', '{n} agents'])}</span>
            </>
          )}
        </span>
      </div>
    </Link>
  )
}
