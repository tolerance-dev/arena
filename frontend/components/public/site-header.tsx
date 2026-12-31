'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LogOut, Menu, Plus, X } from 'lucide-react'
import { Brand } from '@/components/brand'
import { LocaleSwitch } from '@/components/public/locale-switch'
import { Button } from '@/components/ui/button'
import { post } from '@/lib/api'
import { useT } from '@/lib/i18n-client'
import { useMe } from '@/lib/use-me'
import { usePoll } from '@/lib/use-poll'
import { isActive, type Run } from '@/lib/types'
import { cn } from '@/lib/utils'

// Product Hunt's header: logo, 16px semibold nav that takes the accent colour on hover, pill buttons on the right.
// Phones get a menu button instead of the nav. The site is a showcase: visitors look and vote without signing in, so
// there is no "Sign in" button; the admins, who upload and run the agents, sign in at /login.
export function SiteHeader() {
  const { me, loading } = useMe()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const t = useT()
  const admin = !!me?.can_admin
  // How many of the admin's runs are going right now: a live dot on "My agents".
  const mine = usePoll<{ items: Run[] }>(admin ? '/my/runs' : null, 10_000)
  const running = mine.data?.items.filter(isActive).length ?? 0
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        document.getElementById('site-menu-button')?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const nav = [
    { label: t('Рейтинг', 'Ranking'), href: '/coding', active: pathname === '/coding' || pathname.startsWith('/agents') },
    { label: t('Задания', 'Tasks'), href: '/coding#tasks', active: pathname.startsWith('/t/') || pathname.startsWith('/r/') },
    { label: t('Голосовать', 'Vote'), href: '/vote', active: pathname.startsWith('/vote') },
    { label: t('Как считаем', 'How we score'), href: '/how', active: pathname.startsWith('/how') },
    ...(admin ? [{ label: t('Мои агенты', 'My agents'), href: '/my', active: pathname.startsWith('/my'), running }, { label: t('Админка', 'Admin'), href: '/admin', active: pathname.startsWith('/admin') }] : []),
  ]

  async function signOut() {
    await post('/auth/logout')
    window.location.assign('/coding')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-10 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-ink-foreground">{t('К содержанию', 'Skip to content')}</a>
      <div className="mx-auto flex h-[calc(var(--site-header-height)-1px)] max-w-page items-center gap-4 px-4 lg:gap-6 xl:gap-9">
        <Brand href="/coding" />
        <nav aria-label={t('Основное меню', 'Main navigation')} className="hidden items-center gap-4 lg:flex xl:gap-6">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}
              className={cn('rounded-full px-2.5 py-1.5 text-body font-semibold whitespace-nowrap transition-colors hover:bg-secondary hover:text-primary',
                item.active ? 'bg-secondary text-foreground' : 'text-muted-foreground')}>
              {item.label}{!!item.running && <Running n={item.running} />}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <LocaleSwitch className="max-lg:hidden" />
          {admin && !pathname.startsWith('/my') && (
            <Button className="max-xl:w-9 max-xl:px-0" aria-label={t('Загрузить агента', 'Upload agent')}
              render={<Link href="/my" />} nativeButton={false}>
              <Plus /><span className="max-xl:hidden">{t('Загрузить агента', 'Upload agent')}</span>
            </Button>
          )}
          {!loading && me && (
            <>
              {/* The account: an admin's agents, or another account's deletion, live on /my. */}
              <Link href="/my" className="hidden max-w-32 truncate text-body font-semibold transition-colors hover:text-primary xl:block" title={t('Аккаунт', 'Account')}>{me.user.handle}</Link>
              <Button variant="outline" size="icon" onClick={() => void signOut()} aria-label={t('Выйти', 'Sign out')} title={t('Выйти', 'Sign out')}>
                <LogOut />
              </Button>
            </>
          )}
          <Button id="site-menu-button" variant="outline" size="icon" className="lg:hidden" aria-controls="site-menu" aria-label={t('Меню', 'Menu')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav id="site-menu" aria-label={t('Основное меню', 'Main navigation')} className="border-t border-border px-4 pt-2 pb-4 lg:hidden">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}
              onClick={() => setOpen(false)}
              className={cn('flex h-11 items-center rounded-xl px-3 text-title font-semibold',
                item.active ? 'bg-secondary text-foreground' : 'text-muted-foreground')}>
              {item.label}{!!item.running && <Running n={item.running} />}
            </Link>
          ))}
          {me && !admin && (
            <Link href="/my" aria-current={pathname.startsWith('/my') ? 'page' : undefined}
              className={cn('flex h-11 items-center rounded-xl px-3 text-title font-semibold', pathname.startsWith('/my') ? 'bg-secondary text-foreground' : 'text-muted-foreground')}>
              {t('Аккаунт', 'Account')}
            </Link>
          )}
          <LocaleSwitch className="mt-3 ml-3" />
        </nav>
      )}
    </header>
  )
}

// A pulsing dot and the number of runs going right now.
function Running({ n }: { n: number }) {
  return (
    <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-secondary px-1.5 align-middle text-meta font-semibold text-foreground tnum">
      <span className="size-1.5 animate-status-pulse rounded-full bg-primary" />{n}
    </span>
  )
}
