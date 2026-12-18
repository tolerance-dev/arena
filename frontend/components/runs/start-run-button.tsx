'use client'

import Link from 'next/link'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n-client'
import { useMe } from '@/lib/use-me'

// "Run an agent" on a task page, for admins only: the site is a showcase, the admins run the agents. It opens /my with
// the task preselected.
export function StartRunButton({ task }: { task: string }) {
  const t = useT()
  const { me } = useMe()
  if (!me?.can_admin) return null
  return <Button size="lg" render={<Link href={`/my?task=${encodeURIComponent(task)}`} />} nativeButton={false}><Play /> {t('Запустить агента', 'Run an agent')}</Button>
}
