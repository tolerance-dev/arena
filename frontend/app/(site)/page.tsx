import { HomeView } from '@/components/runs/home-view'
import { serverApi } from '@/lib/server-api'
import type { TaskSummary } from '@/lib/types'

// Rendered per request with the ranking in the HTML (search engines, link previews, slow JS); the browser polls on.
export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const tasks = await serverApi<{ items: TaskSummary[] }>('/tasks', { fresh: true })
  return <HomeView initialTasks={tasks} />
}
