'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { api, ApiError, del, put } from '@/lib/api'
import { errorText } from '@/lib/errors'
import type { Exhibition, ExhibitFile, ExhibitHall, ExhibitWork, HallSlug } from '@/lib/exhibit'
import { uploadPicture, uploadVideo } from '@/lib/exhibit-media'
import type { T } from '@/lib/i18n'
import { useT } from '@/lib/i18n-client'
import { useMe } from '@/lib/use-me'
import { cn } from '@/lib/utils'

const area = 'w-full rounded-md border border-input bg-card px-3 py-2 text-body outline-none focus-visible:ring-2 focus-visible:ring-ring'

function hallName(slug: HallSlug, t: T) {
  switch (slug) {
    case 'dog': return t('Поздравить собаку', 'Greet the dog')
    case 'film': return t('Снять кино про праздник', 'Shoot a holiday film')
    case 'duck': return t('Заслужить утку', 'Earn the duck')
  }
}

function problem(e: unknown, t: T) {
  if (e instanceof ApiError) return errorText(e, t)
  return t('Браузер не смог открыть файл. Видео нужно в MP4 (H.264), картинка в PNG, JPEG, WebP, GIF или SVG.', 'The browser couldn’t open the file. Videos must be MP4 (H.264), pictures PNG, JPEG, WebP, GIF or SVG.')
}

// Where the owner hangs the exhibition: a hall's task and source material, and the works with all that is written
// under them. Nothing here needs a deploy.
export function ExhibitAdmin() {
  const t = useT()
  const { me, loading } = useMe()
  const admin = !!me?.can_admin
  const [data, setData] = useState<Exhibition | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    try {
      setData(await api<Exhibition>('/admin/exhibit'))
      setErr('')
    } catch (e) {
      setErr(errorText(e, t))
    }
  }, [t])
  useEffect(() => { if (admin) void load() }, [admin, load])

  if (loading) return <Skeleton className="h-96" />
  if (!admin) {
    return (
      <div className="max-w-md space-y-4">
        <h1 className="serif text-[32px] leading-tight sm:text-[40px]">{t('Выставка', 'Exhibition')}</h1>
        <p className="text-muted-foreground">{t('Эта страница только для админов.', 'This page is for admins only.')}</p>
        {!me && <Button render={<Link href="/login?next=/admin/exhibit" />} nativeButton={false}>{t('Войти', 'Sign in')}</Button>}
      </div>
    )
  }
  return (
    <div className="max-w-[900px] space-y-12">
      <PageHeader title={t('Выставка', 'Exhibition')} actions={<Button variant="outline" render={<Link href="/new_year_2027" />} nativeButton={false}>{t('Посмотреть на сайте', 'See it on the site')}</Button>}>
        {t('Работы на странице /new_year_2027. Изменения видны посетителям сразу, превью ссылок и первая отрисовка обновляются в течение минуты.', 'The works on /new_year_2027. Visitors see changes at once; the first render catches up within a minute.')}
      </PageHeader>
      {err && <p role="alert" className="text-body text-destructive">{err}</p>}
      {!data ? <Skeleton className="h-96" /> : data.halls.map((h) => <HallBlock key={h.slug} hall={h} reload={load} />)}
    </div>
  )
}

function HallBlock({ hall, reload }: { hall: ExhibitHall; reload: () => Promise<void> }) {
  const t = useT()
  const [prompt, setPrompt] = useState(hall.prompt)
  const [editing, setEditing] = useState<string | null>(null) // a work's id, 'new' or nothing
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function save(source: ExhibitFile | null) {
    setBusy(true)
    setErr('')
    try {
      await put(`/admin/exhibit/halls/${hall.slug}`, { prompt, source: source?.hash ?? '', source_w: source?.w ?? 0, source_h: source?.h ?? 0 })
      await reload()
    } catch (e) {
      setErr(problem(e, t))
    }
    setBusy(false)
  }
  async function pickSource(file: File) {
    setBusy(true)
    setErr('')
    try {
      await save((await uploadPicture(file)).preview)
    } catch (e) {
      setErr(problem(e, t))
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={`hall-${hall.slug}`} className="space-y-5 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`hall-${hall.slug}`} className="serif text-[28px] leading-tight">{hallName(hall.slug, t)}</h2>
        {editing !== 'new' && <Button onClick={() => setEditing('new')}><Plus />{t('Добавить работу', 'Add a work')}</Button>}
      </div>
      {hall.slug === 'duck' && (
        <p className="text-body text-muted-foreground">
          {t('Запустить агентов на этом задании: ', 'Run agents at this task: ')}<Link href="/t/duck" className="font-semibold text-primary hover:underline">/t/duck</Link>
          {t('. Когда прогон закончится, вставьте в работу адрес живого превью и скриншот со страницы прогона.', '. When a run is done, put its live preview address and screenshot into the work.')}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="block space-y-1.5 text-ui font-semibold">
          <span>{t('Задание слово в слово', 'The task, word for word')}</span>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} className={cn(area, 'font-normal')} />
        </label>
        <div className="space-y-1.5">
          <p className="text-ui font-semibold">{t('Оригинал (фото)', 'Original (photo)')}</p>
          {hall.source && <img src={hall.source.url} alt="" className="max-h-28 rounded-md border border-border" />}
          <FilePick accept="image/*" busy={busy} label={hall.source ? t('Заменить', 'Replace') : t('Загрузить', 'Upload')} onPick={(f) => void pickSource(f)} />
          {hall.source && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void save(null)}>{t('Убрать', 'Remove')}</Button>}
        </div>
      </div>
      {prompt !== hall.prompt && <Button variant="outline" disabled={busy} onClick={() => void save(hall.source)}>{t('Сохранить задание', 'Save the task')}</Button>}
      {err && <p role="alert" className="text-body text-destructive">{err}</p>}

      {editing === 'new' && <WorkForm hall={hall} onDone={async () => { await reload(); setEditing(null) }} onCancel={() => setEditing(null)} />}
      {!hall.works.length && editing !== 'new' && <EmptyState>{t('Работ пока нет. На сайте на этом месте написано, что краска ещё сохнет.', 'No works yet. The site says the paint is still wet.')}</EmptyState>}
      <ul className="space-y-3">
        {hall.works.map((w) => (
          <li key={w.id}>
            {editing === w.id ? (
              <WorkForm hall={hall} work={w} onDone={async () => { await reload(); setEditing(null) }} onCancel={() => setEditing(null)} />
            ) : (
              <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-3">
                {w.preview ? <img src={w.preview.url} alt="" className="h-16 w-24 rounded-md object-cover" /> : <span className="h-16 w-24 rounded-md bg-muted" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-title font-semibold">{w.model}</p>
                  <p className="text-ui text-muted-foreground tnum">
                    {w.published ? t('На сайте', 'On the site') : t('Скрыта', 'Hidden')} · {t.plural(w.likes, ['{n} лайк', '{n} лайка', '{n} лайков'], ['{n} like', '{n} likes'])}
                  </p>
                </div>
                <Button variant="outline" onClick={() => setEditing(w.id)}>{t('Изменить', 'Edit')}</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function FilePick({ accept, label, busy, onPick }: { accept: string; label: string; busy: boolean; onPick: (f: File) => void }) {
  return (
    <label className={cn('inline-flex h-9 cursor-pointer items-center rounded-full border-2 border-border bg-card px-4 text-body font-semibold hover:border-border-strong hover:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring', busy && 'pointer-events-none opacity-50')}>
      {label}
      <input type="file" accept={accept} disabled={busy} className="sr-only" onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) onPick(f)
      }} />
    </label>
  )
}

// '' → null, '0,12' → 0.12, anything else unreadable → NaN (the form refuses it).
const number = (s: string) => (s.trim() ? Number(s.trim().replace(',', '.')) : null)

function WorkForm({ hall, work, onDone, onCancel }: { hall: ExhibitHall; work?: ExhibitWork; onDone: () => Promise<void>; onCancel: () => void }) {
  const t = useT()
  const [model, setModel] = useState(work?.model ?? '')
  const [tool, setTool] = useState(work?.tool ?? '')
  const [note, setNote] = useState(work?.note ?? '')
  const [appURL, setAppURL] = useState(work?.app_url ?? '')
  const [cost, setCost] = useState(work?.cost_usd?.toString() ?? '')
  const [minutes, setMinutes] = useState(work?.seconds != null ? String(Math.round((work.seconds / 60) * 100) / 100) : '')
  const [attempts, setAttempts] = useState(work?.attempts?.toString() ?? '')
  const [position, setPosition] = useState(String(work?.position ?? hall.works.length + 1))
  const [published, setPublished] = useState(work?.published ?? true)
  const [media, setMedia] = useState(work?.media ?? null)
  const [preview, setPreview] = useState(work?.preview ?? null)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [err, setErr] = useState('')

  async function act(fn: () => Promise<void>) {
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr(problem(e, t))
    }
    setBusy(false)
  }
  const pick = (file: File) => act(async () => {
    const r = file.type.startsWith('video/') ? await uploadVideo(file) : await uploadPicture(file)
    // An app's picture is only its screenshot: a click opens the app.
    setMedia(hall.slug === 'duck' ? null : r.media)
    setPreview(r.preview)
  })
  const pickPoster = (file: File) => act(async () => { setPreview((await uploadPicture(file)).preview) })
  const save = () => act(async () => {
    const [c, m, a, p] = [number(cost), number(minutes), number(attempts), number(position)]
    if ([c, m, a, p].some((x) => Number.isNaN(x))) {
      setErr(t('Цена, время, попытки и порядок — это числа.', 'Cost, time, tries and order are numbers.'))
      return
    }
    const body = {
      hall: hall.slug, position: Math.round(p ?? 0), model, tool, note, app_url: appURL, cost_usd: c, seconds: m == null ? null : Math.round(m * 60),
      attempts: a == null ? null : Math.round(a), published, media: media?.hash ?? '', preview: preview?.hash ?? '', preview_w: preview?.w ?? 0, preview_h: preview?.h ?? 0,
    }
    await api(work ? `/admin/exhibit/works/${work.id}` : '/admin/exhibit/works', { method: work ? 'PUT' : 'POST', body: JSON.stringify(body) })
    await onDone()
  })

  const field = 'block space-y-1.5 text-ui font-semibold'
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }} className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        {media?.type.startsWith('video/')
          ? <video src={media.url} poster={preview?.url} controls preload="none" className="h-36 rounded-md bg-terminal" />
          : preview && <img src={preview.url} alt="" className="h-36 rounded-md border border-border" />}
        <div className="flex flex-wrap items-center gap-2">
          <FilePick busy={busy} accept={hall.slug === 'duck' ? 'image/*' : hall.slug === 'film' ? 'video/mp4,video/webm' : 'image/*'} onPick={(f) => void pick(f)}
            label={hall.slug === 'duck' ? t('Скриншот', 'Screenshot') : hall.slug === 'film' ? t('Видео', 'Video') : t('Картинка', 'Picture')} />
          {hall.slug === 'film' && media && <FilePick busy={busy} accept="image/*" onPick={(f) => void pickPoster(f)} label={t('Своя обложка', 'Own poster')} />}
          <span className="text-ui text-muted-foreground">{busy ? t('Загружаю…', 'Uploading…') : t('до 20 МБ', 'up to 20 MB')}</span>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={field}><span>{t('Модель', 'Model')}</span><Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Claude" maxLength={60} required /></label>
        <label className={field}><span>{t('Чем сделано', 'Made with')}</span><Input value={tool} onChange={(e) => setTool(e.target.value)} placeholder="Claude Code, Opus 5.5" maxLength={80} /></label>
      </div>
      {hall.slug === 'duck' && <label className={field}><span>{t('Адрес сайта', 'The site’s address')}</span><Input type="url" value={appURL} onChange={(e) => setAppURL(e.target.value)} placeholder="https://p-….tolerance.cc" /></label>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <label className={field}><span>{t('Цена, $', 'Cost, $')}</span><Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        <label className={field}><span>{t('Время, мин', 'Time, min')}</span><Input inputMode="decimal" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
        <label className={field}><span>{t('Попыток', 'Tries')}</span><Input inputMode="numeric" value={attempts} onChange={(e) => setAttempts(e.target.value)} /></label>
        <label className={field}><span>{t('Порядок', 'Order')}</span><Input inputMode="numeric" value={position} onChange={(e) => setPosition(e.target.value)} /></label>
      </div>
      <p className="text-ui text-muted-foreground">{t('Чего не знаете, оставьте пустым: на сайте этой строки не будет.', 'Leave empty what you don’t know: the site won’t show it.')}</p>
      <label className={field}><span>{t('Комментарий под работой', 'Note under the work')}</span><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={600} className={cn(area, 'font-normal')} /></label>
      <label className="flex items-center gap-2 text-body font-semibold"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="size-4 accent-primary" />{t('Показывать на сайте', 'Show on the site')}</label>
      {err && <p role="alert" className="text-body text-destructive">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy}>{t('Сохранить', 'Save')}</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>{t('Отмена', 'Cancel')}</Button>
        {work && (removing ? (
          <Button type="button" variant="destructive" className="ml-auto" disabled={busy} onClick={() => void act(async () => { await del(`/admin/exhibit/works/${work.id}`); await onDone() })}>
            {t('Точно удалить вместе с лайками', 'Really delete, likes included')}
          </Button>
        ) : <Button type="button" variant="ghost" className="ml-auto" disabled={busy} onClick={() => setRemoving(true)}>{t('Удалить', 'Delete')}</Button>)}
      </div>
    </form>
  )
}
