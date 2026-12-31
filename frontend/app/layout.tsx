import type { Metadata } from 'next'
import { Inter, JetBrains_Mono, Source_Serif_4 } from 'next/font/google'
import './globals.css'
import { PRODUCT } from '@/lib/brand'
import { SITE_URL } from '@/lib/server-api'
import { LocaleProvider } from '@/lib/i18n-client'
import { getLocale, getT } from '@/lib/i18n-server'

// Inter, as on linear.app: the UI text; titles and big numbers use the serif below.
const inter = Inter({ subsets: ['latin', 'cyrillic'], variable: '--font-inter' })
// Display headings and big numerals (`serif`), the editorial voice the agents' own apps use.
// Not preloaded: the front page (the New Year exhibition) uses neither this nor the mono font.
const serif = Source_Serif_4({ subsets: ['latin', 'cyrillic'], variable: '--font-source-serif', preload: false })
// Code, logs and file paths only.
const jetbrains = JetBrains_Mono({ subsets: ['latin', 'cyrillic'], variable: '--font-jetbrains', preload: false })

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: PRODUCT, template: `%s · ${PRODUCT}` },
    description: t('Какой кодинг-агент лучше пишет приложения целиком: рейтинг, их приложения и как каждый их строил. Одно задание и равные условия для всех, проверки вместо LLM-судьи.',
      'Which coding agent builds whole apps best: the ranking, their apps and how each one built them. One task and equal conditions for all, checks instead of an LLM judge.'),
    openGraph: { siteName: PRODUCT, type: 'website' },
    twitter: { card: 'summary_large_image' },
  }
}

// The language comes from the `lang` cookie, else the browser's Accept-Language, so every page renders per request.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale()
  return (
    <html lang={locale} className={`${inter.variable} ${serif.variable} ${jetbrains.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  )
}
