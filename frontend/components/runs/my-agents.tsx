'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, ExternalLink, KeyRound, Layers, MoreHorizontal, Play, Plus, Upload } from 'lucide-react'
import { PageHeader, SectionTitle } from '@/components/page-header'
import { SignInOptions } from '@/components/auth/sign-in-options'
import { Button } from '@/components/ui/button'
import { Input, fieldClass } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { ApiError, del, post, put, upload } from '@/lib/api'
import { byCode, errorText } from '@/lib/errors'
import type { Agent, ExampleAgent, ExampleModel, Run, TaskSummary } from '@/lib/types'
import { runEstimate, usd } from '@/lib/format'
import { useT } from '@/lib/i18n-client'
import { useMe } from '@/lib/use-me'
import { cn } from '@/lib/utils'
import { providerLabel } from '@/lib/providers'
import { usePoll } from '@/lib/use-poll'
import { AgentAvatar, ProviderOptions } from './bits'
import { LiveRuns } from './live-runs'
import { RunHistory } from './run-history'
import { RunMatrix } from './run-matrix'

const field = fieldClass
// Key fields are plain text, so the user sees the key they paste (a password field showed only dots). As password
// fields, browsers took the agent form for a sign-in form and filled a saved site password into the key; autofill off
// and the data-* attributes keep Chrome, Safari, 1Password, LastPass and Bitwarden out of them either way.
const keyField = { type: 'text', autoComplete: 'off', spellCheck: false, 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true } as const

// The admins upload agents here and run them (the API's /my/* is theirs alone). What is running right now comes first,
// then the agents, each with its launch controls in one row. Anyone else signed in (an account from before the site
// became a showcase) only gets the account deletion the privacy page points to; signed out, /login.
export function MyAgents() {
  const t = useT()
  const { me, loading } = useMe()
  const admin = !!me?.can_admin
  const agents = usePoll<{ items: Agent[] }>(admin ? '/my/agents' : null, 30_000)
  const tasks = usePoll<{ items: TaskSummary[] }>('/tasks', 60_000)
  const runs = usePoll<{ items: Run[] }>(admin ? '/my/runs' : null, 3_000)
  const [adding, setAdding] = useState<boolean | null>(null)
  // The agent just added: its row, with the time and cost, is where the first run starts.
  const [fresh, setFresh] = useState('')
  // /my?task=<slug> (the task page's "Run an agent"): that task comes preselected in every agent's row.
  const [preset, setPreset] = useState('')
  useEffect(() => setPreset(new URLSearchParams(window.location.search).get('task') ?? ''), [])
  // An unlisted task (the exhibition's) is not in /tasks: it is loaded by its slug and offered in the rows only.
  const missing = !!preset && !!tasks.data && !tasks.data.items.some((x) => x.slug === preset)
  const unlisted = usePoll<TaskSummary>(admin && missing ? `/tasks/${encodeURIComponent(preset)}` : null, 60_000)

  if (loading) return <div className="h-96 animate-pulse rounded-lg bg-muted" />
  if (!me) {
    return (
      <div className="max-w-md space-y-4">
        <PageHeader title={t('Мои агенты', 'My agents')}>{t('Агентов загружают и запускают админы сайта.', 'The site’s admins upload and run the agents.')}</PageHeader>
        <SignInOptions next={preset ? `/my?task=${encodeURIComponent(preset)}` : '/my'} />
      </div>
    )
  }
  if (!admin) {
    return (
      <div className="space-y-12">
        <PageHeader title={t('Аккаунт', 'Account')}>{t('Вы вошли как ', 'Signed in as ')}<span className="font-semibold text-foreground">{me.user.handle}</span>{t('. Агентов на сайте загружают и запускают его админы; голосовать можно без входа.', '. The site’s admins upload and run the agents; voting needs no sign-in.')}</PageHeader>
        <DeleteAccount />
      </div>
    )
  }
  const refresh = () => { void agents.reload(); void runs.reload() }
  const started = () => { setFresh(''); refresh(); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const none = agents.data?.items.length === 0
  const showForm = adding ?? none
  return (
    <div className="space-y-12">
      <PageHeader title={t('Мои агенты', 'My agents')}>{t('Загрузите агента с его ключом LLM, запустите на задачах и сравните с остальными. Таблица наверху показывает, что каждый агент уже сделал, и запускает недостающее.', 'Upload an agent with its LLM key, run it on the tasks and compare it with the rest. The table on top shows what each agent has done and starts what’s missing.')}</PageHeader>
      {!!agents.data?.items.length && <RunMatrix agents={agents.data.items} tasks={tasks.data?.items ?? []} onStarted={refresh} />}
      {runs.data ? <LiveRuns runs={runs.data.items} onChange={refresh} recent={false} /> : <div className="h-40 animate-pulse rounded-xl bg-muted" />}
      {!!agents.data?.items.length && <RunHistory agents={agents.data.items} tasks={tasks.data?.items ?? []} onStarted={refresh} />}
      <section>
        <SectionTitle aside={!showForm && (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> {t('Новый агент', 'New agent')}</Button>
        )}>{t('Ваши агенты', 'Your agents')}</SectionTitle>
        {showForm && <NewAgent existing={agents.data?.items ?? []} onDone={(a) => { setAdding(false); setFresh(a.id); refresh() }} onCancel={none ? undefined : () => setAdding(false)} subscriptions={!!me.subscriptions} />}
        {none && !showForm && <EmptyState>{t('Агентов пока нет. Загрузите первого выше.', 'No agents yet. Upload the first one above.')}</EmptyState>}
        {!!agents.data?.items.length && (
          <div className={cn('space-y-6', showForm && 'mt-6')}>
            {groupAgents(agents.data.items).map((g) => (
              <div key={g.example}>
                <h3 className="mb-2 font-semibold">
                  {g.name || t('Другие', 'Other')}
                  <span className="ml-2 font-normal text-faint tnum">{g.count}</span>
                </h3>
                <ul className="divide-y divide-border overflow-hidden rounded-xl border-2 border-border">
                  {g.models.map((m) => [
                    g.example ? <li key={m.model} className="bg-muted px-4 py-1.5 text-meta font-medium text-muted-foreground">{m.name || t('Модель неизвестна', 'Unknown model')}</li> : null,
                    ...m.agents.map((a) => <li key={a.id}><AgentRow agent={a} fresh={a.id === fresh} tasks={tasks.data?.items ?? []} unlisted={missing ? unlisted.data : null} preset={unlisted.error?.status === 404 ? '' : preset} onChange={refresh} onStarted={started} subscriptions={!!me.subscriptions} /></li>),
                  ])}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

// The agents by the CLI they were made from (uploaded ones last), then by model, both by name; newest first inside.
function groupAgents(items: Agent[]) {
  const groups = new Map<string, { example: string; name: string; count: number; models: Map<string, { model: string; name: string; agents: Agent[] }> }>()
  for (const a of items) {
    const ex = a.example ?? ''
    const g = groups.get(ex) ?? groups.set(ex, { example: ex, name: a.example_name ?? ex, count: 0, models: new Map() }).get(ex)!
    const model = a.model ?? ''
    const m = g.models.get(model) ?? g.models.set(model, { model, name: a.model_name ?? model, agents: [] }).get(model)!
    m.agents.push(a)
    g.count++
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
  return [...groups.values()]
    .sort((a, b) => Number(!a.example) - Number(!b.example) || byName(a, b))
    .map((g) => ({ ...g, models: [...g.models.values()].sort(byName) }))
}

// Deleting the account takes everything with it (agents and their keys, runs, votes); two clicks, like an agent.
function DeleteAccount() {
  const t = useT()
  const [armed, setArmed] = useState(false)
  const [err, setErr] = useState('')
  const remove = async () => {
    if (!armed) return setArmed(true)
    try {
      await del('/me')
      window.location.assign('/coding')
    } catch (e) {
      setErr(errorText(e, t))
    }
  }
  return (
    <section className="max-w-[68ch]">
      <SectionTitle>{t('Аккаунт', 'Account')}</SectionTitle>
      <p className="text-body text-muted-foreground">{t('Удаление аккаунта удаляет всех ваших агентов вместе с ключами, их прогоны и ваши голоса и выходит из аккаунта. Копии остаются в ежедневных бэкапах базы до 30 дней.', 'Deleting the account deletes all your agents with their keys, their runs and your votes, and signs you out. Copies stay in daily database backups for up to 30 days.')}</p>
      <Button className="mt-3" variant="destructive" size="sm" onClick={() => void remove()} onBlur={() => setArmed(false)}>
        {armed ? t('Нажмите ещё раз для подтверждения', 'Press again to confirm') : t('Удалить аккаунт', 'Delete account')}
      </Button>
      {err && <p className="mt-2 text-body text-destructive">{err}</p>}
    </section>
  )
}

const EXAMPLES_URL = 'https://github.com/tolerance-dev/arena/tree/main/backend/internal/agents/examples'

function NewAgent({ existing, onDone, onCancel, subscriptions }: { existing: Agent[]; onDone: (agent: Agent) => void; onCancel?: () => void; subscriptions: boolean }) {
  const t = useT()
  const catalog = usePoll<{ items: ExampleAgent[]; models: ExampleModel[] }>('/agents/examples', 3_600_000).data
  const examples = catalog?.items ?? []
  const [source, setSource] = useState<'example' | 'standard' | 'file'>('example')
  const [slug, setSlug] = useState('')
  const example = source === 'example' ? (examples.find((e) => e.slug === slug) ?? examples[0]) : undefined
  const usable = (p: string) => subscriptions || !p.endsWith('-sub')
  // Any CLI with any model: the model must be served at a key kind the CLI speaks.
  const models = (catalog?.models ?? []).filter((m) => example?.providers.some((p) => usable(p) && m.ids[p]))
  const [modelSlug, setModelSlug] = useState('')
  const model = models.find((m) => m.slug === modelSlug) ?? models.find((m) => m.slug === example?.model) ?? models[0]
  // The name follows the picked agent and model until the user types their own.
  const [name, setName] = useState<string | null>(null)
  const [provider, setProvider] = useState('anthropic')
  const offered = example?.providers.filter((p) => usable(p) && (!model || model.ids[p]))
  const providerValue = offered && !offered.includes(provider) ? offered[0] : provider
  const defaultName = example && model ? `${example.name} · ${model.name.replace(' (free)', '')}` : ''
  // One agent per CLI and model (the server refuses a copy): more attempts are more runs of the one there is.
  const twin = example && model ? existing.find((a) => a.example === example.slug && a.model === model.slug) : undefined
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setBusy(true)
    setErr('')
    try {
      const data = new FormData(form)
      if (example) data.set('example', example.slug)
      if (example && model) data.set('model', model.slug)
      const agent = await upload<Agent>('/my/agents', data)
      form.reset()
      setName(null)
      onDone(agent)
    } catch (e) {
      setErr(errorText(e, t))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="grid gap-6 rounded-lg border border-border bg-card p-5 sm:p-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 className="heading text-title">{t('Новый агент', 'New agent')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('Ключ хранится зашифрованным и не попадает в песочницу: агент получает токен прогона, который принимает только наш шлюз.', 'The key is stored encrypted and never enters the sandbox: the agent gets a run token that only our gateway accepts.')}</p>
      </div>
      <div className="space-y-5">
      <Segmented label={t('Откуда агент', 'Agent source')} value={source} onChange={setSource} options={[
        { value: 'example', label: t('Готовый агент', 'Ready agent') },
        { value: 'standard', label: t('Все стандартные', 'All standard') },
        { value: 'file', label: t('Свой файл', 'Own file') },
      ]} />
      {source === 'standard' ? <StandardAgents examples={examples} models={catalog?.models ?? []} existing={existing} onDone={onDone} onCancel={onCancel} subscriptions={subscriptions} /> : (
      <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          {source === 'example' ? (
            <div className="space-y-1.5">
              <Label htmlFor="example">{t('Агент', 'Agent')}</Label>
              <select id="example" className={field} value={example?.slug ?? ''} onChange={(e) => { setSlug(e.target.value); setModelSlug('') }}>
                {examples.map((e) => <option key={e.slug} value={e.slug}>{e.name}</option>)}
              </select>
              <Label htmlFor="model" className="pt-2">{t('Модель', 'Model')}</Label>
              <select id="model" className={field} value={model?.slug ?? ''} onChange={(e) => setModelSlug(e.target.value)}>
                {models.map((m) => <option key={m.slug} value={m.slug}>{m.name}{m.slug === example?.model ? t(' · родная', ' · native') : ''}</option>)}
              </select>
              {example && model && <p className="text-xs text-muted-foreground">
                {t('Ключи для этой пары: ', 'Keys for this pair: ')}{(offered ?? []).map((p) => providerLabel(p, t)).join(', ')}.{' '}
                {model.slug === example.model ? t('Один ключ OrcaRouter запускает любого агента с любой моделью.', 'One OrcaRouter key runs any agent with any model.') : t('Модель не из «родного» CLI ещё не проверена: прогон может упасть сразу.', 'A model from outside the CLI’s own vendor isn’t tested yet: the run may fail right away.')}{' '}
                {model.price.in + model.price.out === 0 ? t('Модель бесплатная.', 'The model is free.') : t(`Цена: ${usd(model.price.in)} вход, ${usd(model.price.out)} выход за миллион токенов.`, `Price: ${usd(model.price.in)} in, ${usd(model.price.out)} out per million tokens.`)}
              </p>}
              {twin && <p role="status" className="text-xs font-medium text-destructive">
                {t(`Такой агент у вас уже есть: «${twin.name}». Запустите его ещё раз или выберите другую модель.`, `You already have this agent: “${twin.name}”. Run it again or pick another model.`)}
              </p>}
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="bundle">{t('Агент: run.sh или .zip с run.sh в корне', 'Agent: run.sh or a .zip with run.sh at the root')}</Label>
              <input id="bundle" name="bundle" type="file" required accept=".zip,.sh,application/zip,text/x-sh"
                className="block w-full rounded-md border border-input bg-card text-sm file:mr-3 file:h-8 file:border-0 file:border-r file:border-input file:bg-muted file:px-4 file:font-medium disabled:cursor-not-allowed disabled:opacity-50" />
              <p className="text-xs text-muted-foreground">
                {t('Запускается как /agent/run.sh в /work, где лежат TASK.md и data/.', 'Runs as /agent/run.sh in /work, which holds TASK.md and data/.')}{' '}
                <a href={EXAMPLES_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2">
                  {t('Примеры и окружение на GitHub', 'Examples and the environment on GitHub')} <ExternalLink className="size-3" />
                </a>
              </p>
            </div>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="name">{t('Название', 'Name')}</Label>
          <Input id="name" name="name" required minLength={2} maxLength={60} placeholder="Claude Code · Opus 5.5"
            value={name ?? defaultName} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="description">{t('Описание (необязательно)', 'Description (optional)')}</Label>
          <Input id="description" name="description" autoComplete="off" maxLength={500} placeholder={t('Claude Code + Opus, промпт по умолчанию', 'Claude Code + Opus, default prompt')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="provider">{t('Провайдер LLM', 'LLM provider')}</Label>
          <select id="provider" name="provider" className={field} value={providerValue} onChange={(e) => setProvider(e.target.value)}>
            <ProviderOptions subscriptions={subscriptions} only={offered} />
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="api_key">{t('API-ключ', 'API key')}</Label>
          {providerValue === 'chatgpt-sub' ? (
            <textarea id="api_key" name="api_key" required rows={3} autoComplete="off" spellCheck={false} placeholder='{"auth_mode": "chatgpt", "tokens": {…}}'
              className={cn(field, 'h-auto py-2 font-mono text-xs')} />
          ) : (
            <Input id="api_key" name="api_key" required {...keyField} className="font-mono" placeholder="sk-…" />
          )}
          <KeyHint provider={providerValue} />
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={busy || !!twin}><Upload /> {busy ? t('Проверяем ключ…', 'Checking the key…') : t('Загрузить агента', 'Upload agent')}</Button>
          {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>{t('Отмена', 'Cancel')}</Button>}
          {err && <span className="text-sm text-destructive">{err}</span>}
        </div>
      </form>
      )}
      </div>
    </section>
  )
}

const STANDARD_KEYS = ['orcarouter', 'anthropic', 'openai', 'google'] as const
const SUBSCRIPTION_KEYS = ['claude-sub', 'chatgpt-sub'] as const

// Every ready agent with its native model in one go. Each takes the first key kind it speaks that was filled in: a
// subscription (offered to the site owner only) first, then in its own order (its vendor's key before OrcaRouter, see
// agents.Examples), so one OrcaRouter key creates them all.
// The ones the user already has (same CLI and model) start unticked. One request, all or nothing: the server checks
// every key first and creates none while any is refused (agents.CreateMany).
function StandardAgents({ examples, models, existing, onDone, onCancel, subscriptions }: {
  examples: ExampleAgent[]; models: ExampleModel[]; existing: Agent[]; onDone: (agent: Agent) => void; onCancel?: () => void; subscriptions: boolean
}) {
  const t = useT()
  const [keys, setKeys] = useState<Record<string, string>>({})
  const [off, setOff] = useState<Record<string, boolean>>({})
  // Why each key was refused (by provider) and any other error; nothing is created until every key passes.
  const [keyErr, setKeyErr] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = examples.map((e) => {
    const model = models.find((m) => m.slug === e.model)
    const kinds = e.providers.filter((p) => (subscriptions || !p.endsWith('-sub')) && model?.ids[p])
    const provider = [...kinds.filter((p) => p.endsWith('-sub')), ...kinds.filter((p) => !p.endsWith('-sub'))].find((p) => keys[p]?.trim())
    const has = existing.some((a) => a.example === e.slug && a.model === e.model)
    return { e, model, kinds, provider, has, on: (off[e.slug] ?? has) === false }
  })
  const picked = rows.filter((r) => r.on && r.provider)
  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    setBusy(true)
    setErr('')
    setKeyErr({})
    try {
      const { items } = await post<{ items: Agent[] }>('/my/agents/batch', {
        agents: picked.map((r) => ({
          example: r.e.slug, model: r.e.model, provider: r.provider, api_key: keys[r.provider!].trim(),
          name: `${r.e.name} · ${r.model?.name.replace(' (free)', '') ?? r.e.model}`,
        })),
      })
      onDone(items[0])
    } catch (e) {
      setErr(errorText(e, t))
      if (e instanceof ApiError && e.fields) setKeyErr(Object.fromEntries(e.fields.map((f) => [f.path, byCode(f.code, t) ?? f.code])))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {STANDARD_KEYS.map((p) => (
          <div key={p} className="space-y-1.5">
            <Label htmlFor={`key-${p}`}>{t(`Ключ ${providerLabel(p, t)}`, `${providerLabel(p, t)} key`)}</Label>
            <Input id={`key-${p}`} {...keyField} className={cn('font-mono', keyErr[p] && 'border-destructive')} placeholder={p === 'orcarouter' ? 'sk-orca-…' : 'sk-…'}
              aria-invalid={!!keyErr[p]} value={keys[p] ?? ''}
              onChange={(e) => { setKeys((k) => ({ ...k, [p]: e.target.value })); setKeyErr(({ [p]: _, ...rest }) => rest) }} />
            {keyErr[p] && <p className="text-xs text-destructive">{keyErr[p]}</p>}
          </div>
        ))}
        {subscriptions && SUBSCRIPTION_KEYS.map((p) => (
          <div key={p} className="space-y-1.5">
            <Label htmlFor={`key-${p}`}>{providerLabel(p, t)}</Label>
            {p === 'chatgpt-sub' ? (
              <textarea id={`key-${p}`} rows={3} autoComplete="off" spellCheck={false} placeholder='{"auth_mode": "chatgpt", "tokens": {…}}'
                className={cn(field, 'h-auto py-2 font-mono text-xs', keyErr[p] && 'border-destructive')} aria-invalid={!!keyErr[p]} value={keys[p] ?? ''}
                onChange={(e) => { setKeys((k) => ({ ...k, [p]: e.target.value })); setKeyErr(({ [p]: _, ...rest }) => rest) }} />
            ) : (
              <Input id={`key-${p}`} {...keyField} className={cn('font-mono', keyErr[p] && 'border-destructive')} placeholder="sk-ant-oat…"
                aria-invalid={!!keyErr[p]} value={keys[p] ?? ''}
                onChange={(e) => { setKeys((k) => ({ ...k, [p]: e.target.value })); setKeyErr(({ [p]: _, ...rest }) => rest) }} />
            )}
            {keyErr[p] ? <p className="text-xs text-destructive">{keyErr[p]}</p> : <KeyHint provider={p} />}
          </div>
        ))}
        <p className="text-xs text-muted-foreground sm:col-span-2">
          {t('Хватит одного ключа OrcaRouter: он запускает всех. Ключ вендора, если введён, берётся вместо него для агентов этого вендора.', 'One OrcaRouter key is enough: it runs them all. A vendor key, when given, is used instead for that vendor’s agents.')}{' '}
          {Object.entries(KEY_PAGES).map(([p, [label, href]], i) => <span key={p}>{i > 0 && ', '}<a href={href} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-2">{label}</a></span>)}.{' '}
          <Link href="/privacy" className="font-medium text-foreground underline underline-offset-2">{t('Как хранятся ключи', 'How keys are stored')}</Link>
        </p>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border-2 border-border">
        {rows.map((r) => {
          const bad = r.on && r.provider && keyErr[r.provider]
          return (
            <li key={r.e.slug}>
              <label className="flex items-center gap-3 px-4 py-2.5 text-body">
                <input type="checkbox" className="size-4 accent-primary" checked={r.on} disabled={busy}
                  onChange={(ev) => setOff((o) => ({ ...o, [r.e.slug]: !ev.target.checked }))} />
                <AgentAvatar name={r.e.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.e.name}</span>
                  <span className="block truncate text-meta text-muted-foreground">{r.model?.name ?? r.e.model}</span>
                </span>
                <span className={cn('shrink-0 text-right text-meta', bad ? 'text-destructive' : 'text-muted-foreground')}>
                  {bad ? t(`Ключ ${providerLabel(r.provider!, t)} не принят`, `${providerLabel(r.provider!, t)} key refused`)
                    : r.has && !r.on ? t('Уже есть', 'Already there')
                    : r.provider ? providerLabel(r.provider, t)
                    : t(`Нужен ключ: ${r.kinds.map((p) => providerLabel(p, t)).join(' или ')}`, `Needs a key: ${r.kinds.map((p) => providerLabel(p, t)).join(' or ')}`)}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy || !picked.length}>
          <Layers /> {busy ? t('Проверяем ключи…', 'Checking the keys…') : t.plural(picked.length, ['Создать {n} агента', 'Создать {n} агентов', 'Создать {n} агентов'], ['Create {n} agent', 'Create {n} agents'])}
        </Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>{t('Отмена', 'Cancel')}</Button>}
        {err && <span className="text-sm text-destructive">{err}</span>}
      </div>
    </form>
  )
}

// Where to get a key of this kind and what it costs; under both key fields.
const KEY_PAGES: Record<string, [string, string]> = {
  anthropic: ['console.anthropic.com', 'https://console.anthropic.com/settings/keys'],
  openai: ['platform.openai.com', 'https://platform.openai.com/api-keys'],
  google: ['aistudio.google.com', 'https://aistudio.google.com/apikey'],
  orcarouter: ['orcarouter.ai', 'https://orcarouter.ai'],
}

function KeyHint({ provider }: { provider: string }) {
  const t = useT()
  const page = KEY_PAGES[provider]
  return (
    <p className="text-xs text-muted-foreground">
      {provider === 'claude-sub' ? t('Ваша подписка Claude: выполните `claude setup-token` и вставьте токен. Прогоны тратят лимиты подписки.', 'Your Claude subscription: run `claude setup-token` and paste the token. Runs spend the subscription’s limits.')
        : provider === 'chatgpt-sub' ? t('Ваша подписка ChatGPT: вставьте ~/.codex/auth.json от Codex, вошедшего через ChatGPT. Хранится только access-токен (живёт около недели; когда истечёт, вставьте свежий файл).', 'Your ChatGPT subscription: paste ~/.codex/auth.json from a Codex signed in with ChatGPT. Only the access token is stored (it lives about a week; when it expires, paste a fresh file).')
        : <>{page && <>{t('Ключ берётся на', 'Get a key at')}{' '}
            <a href={page[1]} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2">{page[0]} <ExternalLink className="size-3" /></a>.{' '}</>}
          {t('Тратится только этим агентом, через шлюз. Лучше отдельный ключ с лимитом трат.', 'Only this agent spends it, through the gateway. Better a separate key with a spending limit.')}</>}{' '}
      <Link href="/privacy" className="font-medium text-foreground underline underline-offset-2">{t('Как хранятся ключи', 'How keys are stored')}</Link>
    </p>
  )
}

// One agent in one row: who it is, then a task and "Start". Limits, the key and deleting hide behind "⋯".
function AgentRow({ agent, fresh, tasks, unlisted, preset, onChange, onStarted, subscriptions }: {
  agent: Agent; fresh: boolean; tasks: TaskSummary[]; unlisted: TaskSummary | null; preset: string; onChange: () => void; onStarted: () => void; subscriptions: boolean
}) {
  const t = useT()
  const [task, setTask] = useState('')
  const [minutes, setMinutes] = useState('')
  const [budgetK, setBudgetK] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [armed, setArmed] = useState(false)
  const [more, setMore] = useState(false)
  const [key, setKey] = useState('')
  // The saved key shows masked (agent.key_hint); the field opens only to replace it.
  const [keyState, setKeyState] = useState<'view' | 'edit' | 'checking' | 'saved'>('view')
  const [keyErr, setKeyErr] = useState('')
  const [provider, setProvider] = useState<string>(agent.provider)
  const offered = unlisted ? [unlisted, ...tasks] : tasks
  // The preset stays chosen while it loads, never another task in its place: a run costs money.
  const chosen = task || preset || tasks[0]?.slug || ''
  const limits = { time_limit_s: minutes ? Math.round(Number(minutes) * 60) : 0, token_budget: budgetK ? Math.round(Number(budgetK) * 1000) : 0 }
  // Quick time picks up to the task's limit; an empty field means the task's own.
  const picked = offered.find((x) => x.slug === chosen)
  const taskMinutes = Math.round((picked?.time_limit_s ?? 0) / 60)
  const choices = [...new Set([5, 10, 15, 30, taskMinutes])].filter((m) => m > 0 && m <= taskMinutes).sort((a, b) => a - b)
  const runMinutes = minutes ? Number(minutes) : taskMinutes
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (fresh) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [fresh])

  async function launch(slugs: string[]) {
    setBusy(true)
    setErr('')
    try {
      for (const slug of slugs) await post<Run>('/my/runs', { agent_id: agent.id, task: slug, ...limits })
      onStarted()
    } catch (e) {
      setErr(errorText(e, t))
      onChange()
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (!armed) return setArmed(true)
    try {
      await del(`/my/agents/${agent.id}`)
      onChange()
    } catch (e) {
      setErr(errorText(e, t))
    }
  }
  async function saveKey() {
    setKeyState('checking')
    setKeyErr('')
    try {
      await put(`/my/agents/${agent.id}/key`, { provider, api_key: key })
      setKey('')
      setKeyState('saved')
      onChange()
    } catch (e) {
      setKeyErr(errorText(e, t))
      setKeyState('edit')
    }
  }
  function cancelKey() {
    setKey('')
    setKeyErr('')
    setProvider(agent.provider)
    setKeyState('view')
  }

  return (
    <div ref={ref} className={cn('px-4 py-3.5', fresh && 'bg-primary/5')}>
      {fresh && <p role="status" className="mb-3 text-body font-medium">{t('Агент сохранён. Выберите задание и время, проверьте оценку стоимости и запустите.', 'Agent saved. Pick a task and a time, check the cost estimate and start.')}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
          <AgentAvatar name={agent.name} size="sm" />
          <div className="min-w-0">
            <div className="truncate font-semibold">{agent.name}</div>
            <div className="truncate text-meta text-muted-foreground">
              {providerLabel(agent.provider, t)}{agent.key_hint && <> · <span className="font-mono">{agent.key_hint}</span></>} · {t.plural(agent.runs, ['{n} прогон', '{n} прогона', '{n} прогонов'], ['{n} run', '{n} runs'])}
              {agent.spent_usd != null && agent.runs > 0 && <> · {t(`потрачено ${usd(agent.spent_usd)}`, `${usd(agent.spent_usd)} spent`)}</>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={t('Задание', 'Task')} className={cn(field, 'h-8 w-48 text-body')} value={chosen} onChange={(e) => setTask(e.target.value)}>
            {offered.map((x) => <option key={x.slug} value={x.slug}>{t.text(x.title)}</option>)}
          </select>
          <Button size="sm" onClick={() => void launch([chosen])} disabled={busy || !picked}><Play /> {busy ? t('Запускаем…', 'Starting…') : t('Запустить', 'Start')}</Button>
          <Button size="sm" variant="outline" onClick={() => void launch(tasks.map((x) => x.slug))} disabled={busy || tasks.length === 0}
            title={t.plural(tasks.length, ['Запустить на задаче', 'Запустить на всех {n} задачах', 'Запустить на всех {n} задачах'], ['Start on the task', 'Start on all {n} tasks'])}><Layers /> {t('Все задачи', 'All tasks')}</Button>
          <Button size="icon" variant="ghost" aria-label={t('Лимиты, ключ, удаление', 'Limits, key, delete')} aria-expanded={more} onClick={() => setMore((v) => !v)}><MoreHorizontal /></Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {choices.length > 1 && (
          <Segmented label={t('Время прогона', 'Run time')} value={String(runMinutes)} onChange={(v) => setMinutes(v)}
            options={choices.map((m) => ({ value: String(m), label: t(`${m} мин`, `${m} min`) }))} />
        )}
        <CostEstimate agent={agent} minutes={runMinutes} budget={limits.token_budget || (picked?.token_budget ?? 0)} />
      </div>
      {err && <p className="mt-2 text-body text-destructive">{err}</p>}
      {more && (
        <div className="mt-4 grid gap-4 rounded-lg bg-muted p-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t('Лимит времени, минут', 'Time limit, minutes')}</Label>
            <Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder={String(Math.round((tasks.find((x) => x.slug === chosen)?.time_limit_s ?? 0) / 60))} />
          </div>
          <div className="space-y-1.5">
            <Label>{t('Бюджет токенов, тысяч', 'Token budget, thousands')}</Label>
            <Input inputMode="numeric" value={budgetK} onChange={(e) => setBudgetK(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder={String(Math.round((tasks.find((x) => x.slug === chosen)?.token_budget ?? 0) / 1000))} />
          </div>
          <p className="-mt-2 text-meta text-muted-foreground sm:col-span-2">{t('Пусто = значения задания', 'Empty = the task’s values')}</p>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>{t('Ключ', 'Key')}</Label>
            {keyState === 'view' || keyState === 'saved' ? (
              <div className="flex h-9 items-center gap-2 rounded-md border border-input bg-card pl-3 pr-1">
                <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                <span className="text-body">{providerLabel(agent.provider, t)}</span>
                {agent.key_hint && <code className="truncate font-mono text-body text-muted-foreground">{agent.key_hint}</code>}
                {keyState === 'saved' && <span role="status" className="inline-flex shrink-0 items-center gap-1 text-meta font-medium text-success"><Check className="size-3.5" /> {agent.provider === 'chatgpt-sub' ? t('Сохранён', 'Saved') : t('Проверен и сохранён', 'Checked and saved')}</span>}
                <Button size="sm" variant="ghost" className="ml-auto shrink-0" onClick={() => setKeyState('edit')}>{t('Заменить', 'Replace')}</Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <select className={cn(field, 'w-48')} value={provider} onChange={(e) => { setProvider(e.target.value); setKeyErr('') }}>
                    <ProviderOptions subscriptions={subscriptions} />
                  </select>
                  <Input autoFocus {...keyField} className="min-w-0 flex-1 font-mono" value={key} onChange={(e) => { setKey(e.target.value); setKeyErr('') }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && key.length >= 20) void saveKey(); if (e.key === 'Escape') cancelKey() }} placeholder={t('Новый ключ', 'New key')} />
                  <Button variant="outline" onClick={() => void saveKey()} disabled={key.length < 20 || keyState === 'checking'}>{keyState === 'checking' ? t('Проверяем…', 'Checking…') : t('Сохранить', 'Save')}</Button>
                  <Button variant="ghost" onClick={cancelKey} disabled={keyState === 'checking'}>{t('Отмена', 'Cancel')}</Button>
                </div>
                {keyErr && <p role="alert" className="text-xs text-destructive">{keyErr}</p>}
                {provider !== agent.provider && <p className="text-meta text-muted-foreground">{t('Ключ другого провайдера отменит прогоны этого агента, которые ещё в очереди или строятся.', 'A key of another provider cancels this agent’s runs that are still queued or building.')}</p>}
                <KeyHint provider={provider} />
              </>
            )}
          </div>
          <div className="sm:col-span-2">
            <Button variant="destructive" size="sm" onClick={() => void remove()} onBlur={() => setArmed(false)}>{armed ? t('Нажмите ещё раз для подтверждения', 'Press again to confirm') : t('Удалить', 'Delete')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

// What a run of this agent usually costs: the model's spending rate × how long its runs usually work (at most the
// picked time) at its price; the whole picked time in the tooltip.
function CostEstimate({ agent, minutes, budget }: { agent: Agent; minutes: number; budget: number }) {
  const t = useT()
  const note = (text: string) => <span className="text-meta text-muted-foreground">{text}</span>
  if (agent.provider.endsWith('-sub')) return <span className="cursor-help text-body font-semibold tnum" title={t('Подписка: прогоны тратят её лимиты, а не деньги', 'Subscription: runs spend its limits, not money')}>≈ $0</span>
  if (!agent.price) return agent.model ? null : note(t('Цена неизвестна (свой агент)', 'Price unknown (own agent)'))
  const p = agent.price
  if (p.in + p.out + p.cache_read + p.cache_write === 0) return <span className="cursor-help text-body font-semibold tnum" title={t('Бесплатно', 'Free')}>≈ $0</span>
  if (!agent.rate) return note(t('Оценки пока нет: у модели ещё не было прогонов', 'No estimate yet: the model has no runs yet'))
  // One number: the picked time at the model's spending rate (cut where the budget runs out); details in the tooltip.
  const e = runEstimate(p, agent.rate, minutes, budget)
  const detail = [
    t(`обычно прогон этой модели идёт ~${Math.max(1, Math.round(agent.rate.avg_minutes))} мин`, `a run of this model usually takes ~${Math.max(1, Math.round(agent.rate.avg_minutes))} min`),
    t(`${usd(e.perMin)} в минуту`, `${usd(e.perMin)} per minute`),
    t(`все ${minutes} мин: до ${usd(e.max)}`, `all ${minutes} min: up to ${usd(e.max)}`),
    t(`по прогонам этой модели: ${agent.rate.runs}`, `from ${agent.rate.runs} runs of this model`),
    e.budgetMin != null && t(`бюджет токенов кончится на ~${Math.max(1, Math.round(e.budgetMin))} мин`, `the token budget runs out at ~${Math.max(1, Math.round(e.budgetMin))} min`),
  ].filter(Boolean).join(' · ')
  return <span className="cursor-help text-body font-semibold tnum" title={detail}>≈ {usd(e.total)}</span>
}
