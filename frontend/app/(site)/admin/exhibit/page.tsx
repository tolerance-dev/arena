import type { Metadata } from 'next'
import { ExhibitAdmin } from '@/components/exhibit/exhibit-admin'
import { getT } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('Выставка', 'Exhibition') }
}

export default function Page() {
  return <ExhibitAdmin />
}
