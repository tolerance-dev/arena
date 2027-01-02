import type { Metadata } from 'next'
import { HomeView } from '@/components/runs/home-view'
import { getT } from '@/lib/i18n-server'
import { serverApi } from '@/lib/server-api'
import type { TaskSummary } from '@/lib/types'

// Hidden for now: Next gives no address to a folder that starts with _. To bring the ranking back, move this file to
// the route it should have and return its links (the header's Ranking and Tasks, the breadcrumbs).
//
// Rendered per request with the ranking in the HTML (search engines, link previews, slow JS); the browser polls on.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('Арена кодинг-агентов', 'Coding agent arena') }
}

export default async function HomePage() {
  const tasks = await serverApi<{ items: TaskSummary[] }>('/tasks', { fresh: true })
  return <HomeView initialTasks={tasks} />
}
