import type { Metadata } from 'next'
import { Sofia_Sans, Sofia_Sans_Extra_Condensed } from 'next/font/google'
import { ExhibitView } from '@/components/exhibit/fable/exhibit-view'
import type { Exhibition } from '@/lib/exhibit'
import { getShareT } from '@/lib/i18n-server'
import { serverApi } from '@/lib/server-api'

const text = Sofia_Sans({ subsets: ['latin', 'cyrillic'], variable: '--font-ny' })
const display = Sofia_Sans_Extra_Condensed({ subsets: ['latin', 'cyrillic'], weight: '900', variable: '--font-ny-display' })

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShareT()
  const title = t('Нейросети встречают Новый год', 'AIs ring in the New Year')
  const description = t('Нейросети получили три задания: поздравить собаку, снять кино про праздник и сделать сайт, где можно заслужить рецепт утки. Смотрите, что вышло.',
    'AIs got three tasks: greet a dog, shoot a holiday film and build a site where you can earn a duck recipe. See what they made.')
  return { title: { absolute: title }, description, openGraph: { title, description, url: '/new_year_2027/fable' }, robots: { index: false } }
}

// The works come with the page (cached for a minute, so a crowd from an article costs the api nothing); the browser
// then asks for fresh counts and its own hearts.
export default async function ExhibitPage() {
  const initial = await serverApi<Exhibition>('/exhibit')
  return <div className={`${text.variable} ${display.variable}`}><ExhibitView initial={initial} /></div>
}
