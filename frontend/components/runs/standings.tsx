'use client'

import { usd } from '@/lib/format'
import { useT } from '@/lib/i18n-client'
import { providerLabel, SUBSCRIPTIONS } from '@/lib/providers'
import { isVoted, type Run, type TaskSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

export type Standing = {
  id: string; name: string; owner: string; provider: string; model_name?: string; cells: Record<string, Run>
  average: number; rank: number; solved: number
  cost: number | null; seconds: number | null // averages over its median runs with a known value
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

// The tasks a score ranks: the voted ones (invent, startup) are ranked by people's votes, their checks only gate the run.
export const scoredTasks = (tasks: TaskSummary[]) => tasks.filter((x) => !isVoted(x.kind))

// Agents ranked by the average of their median score on every scored task (a task they have not run counts as 0). Equal
// averages share a place (1, 1, 3), as arena boards do.
export function rankAgents(all: TaskSummary[]): Standing[] {
  const tasks = scoredTasks(all)
  const rows = new Map<string, Pick<Standing, 'id' | 'name' | 'owner' | 'provider' | 'model_name' | 'cells'>>()
  for (const task of tasks) {
    for (const r of task.leaderboard) {
      if (r.score == null) continue
      const row = rows.get(r.agent.id) ?? { id: r.agent.id, name: r.agent.name, owner: r.agent.owner, provider: r.agent.provider, model_name: r.agent.model_name, cells: {} }
      row.cells[task.slug] = r
      rows.set(r.agent.id, row)
    }
  }
  const sorted = [...rows.values()]
    .map((row) => {
      const runs = Object.values(row.cells)
      return {
        ...row, rank: 0, solved: runs.length,
        average: Math.round(tasks.reduce((s, x) => s + (row.cells[x.slug]?.score ?? 0), 0) / Math.max(1, tasks.length)),
        cost: mean(runs.flatMap((r) => (r.cost_usd == null ? [] : [r.cost_usd]))),
        seconds: mean(runs.flatMap((r) => (r.agent_seconds == null ? [] : [r.agent_seconds]))),
      }
    })
    .sort((a, b) => b.average - a.average || a.name.localeCompare(b.name))
  sorted.forEach((row, i) => { row.rank = i > 0 && sorted[i - 1].average === row.average ? sorted[i - 1].rank : i + 1 })
  return sorted
}

// The model in front and the CLI under it, as agent benchmarks show them ("Claude Opus 5.5" over "Claude Code"):
// a ready agent is named "<CLI> · <model>". An agent without a known model keeps its name.
export function agentLabel(row: Pick<Standing, 'name' | 'model_name'>): { title: string; sub: string | null } {
  const m = row.model_name
  if (!m) return { title: row.name, sub: null }
  const cli = row.name.split(' · ')[0].trim()
  // "(free)" is said by the cost column.
  return { title: m.replace(/\s*\(free\)$/i, ''), sub: cli && cli !== row.name && cli !== m ? cli : null }
}

// Every agent's median run at every task, voted ones included: agent id → task slug → run.
export function medianRuns(all: TaskSummary[]): Map<string, Record<string, Run>> {
  const out = new Map<string, Record<string, Run>>()
  for (const task of all) {
    for (const r of task.leaderboard) {
      const cells = out.get(r.agent.id) ?? {}
      cells[task.slug] = r
      out.set(r.agent.id, cells)
    }
  }
  return out
}

// What a run costs: dollars at the model's list price, a pill when it costs nothing per run (a subscription, a free
// model), a dash when the model is unknown.
export function CostValue({ cost, provider, className }: { cost: number | null; provider: string; className?: string }) {
  const t = useT()
  if (cost === 0) {
    return (
      <span className={cn('inline-flex h-6 items-center rounded-full bg-secondary px-2 text-meta font-medium whitespace-nowrap text-muted-foreground', className)} title={providerLabel(provider, t)}>
        {SUBSCRIPTIONS.some((x) => x.value === provider) ? t('подписка', 'subscription') : t('бесплатно', 'free')}
      </span>
    )
  }
  return <span className={cn('tnum', className)} title={cost != null ? t('По прайсу модели', 'At the model’s list price') : undefined}>{usd(cost)}</span>
}

// A score in a chip tinted by the same bands as scoreTone (bits.tsx): green from 75, amber from 45.
export function ScoreChip({ score, className }: { score: number; className?: string }) {
  const tone = score >= 75 ? 'bg-success/12 text-success' : score >= 45 ? 'bg-warning/12 text-warning' : 'bg-destructive/12 text-destructive'
  return <span className={cn('inline-flex h-8 w-11 items-center justify-center rounded-lg text-body font-semibold tnum', tone, className)}>{score}</span>
}
