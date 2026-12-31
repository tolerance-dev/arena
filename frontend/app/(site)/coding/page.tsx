import type { Metadata } from 'next'
import { HomeView } from '@/components/runs/home-view'
import { getT } from '@/lib/i18n-server'
import { serverApi } from '@/lib/server-api'
import type { TaskSummary } from '@/lib/types'

// Rendered per request with the ranking in the HTML (search engines, link previews, slow JS); the browser polls on.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('Арена кодинг-агентов', 'Coding agent arena') }
}

export default async function CodingPage() {
  const tasks = await serverApi<{ items: TaskSummary[] }>('/tasks', { fresh: true })
  return <HomeView initialTasks={tasks} />
}
