'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LogOut, Menu, Plus, X } from 'lucide-react'
import { useSignIn } from '@/components/auth/sign-in-dialog'
import { Brand } from '@/components/brand'
import { LocaleSwitch } from '@/components/public/locale-switch'
import { loginHref } from '@/components/public/return-path'
import { Button } from '@/components/ui/button'
import { post } from '@/lib/api'
import { useT } from '@/lib/i18n-client'
import { useMe } from '@/lib/use-me'
import { isActive } from '@/components/runs/bits'
import { usePoll } from '@/lib/use-poll'
import type { Agent, Run } from '@/lib/types'
import { cn } from '@/lib/utils'

// Product Hunt's header: logo, 16px semibold nav that takes the accent colour on hover, pill buttons on the right.
// Phones get a menu button instead of the nav. returnTo overrides the post-sign-in destination (404).
// The site is a showcase: uploading and running agents is the admins' ("Upload agent" is theirs only). "My agents"
// stays for anyone who already has agents, so they can still manage and delete them and their keys.
export function SiteHeader({ returnTo }: { returnTo?: string }) {
  const { me, loading } = useMe()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const signIn = useSignIn()
  const t = useT()
  // How many of the user's runs are going right now: a live dot on "My agents".
  const admin = !!me?.can_admin
  const owned = usePoll<{ items: Agent[] }>(me && !admin ? '/my/agents' : null, 60_000)
  const hasAgents = admin || !!owned.data?.items.length
  const mine = usePoll<{ items: Run[] }>(hasAgents ? '/my/runs' : null, 10_000)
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
    { label: t('Рейтинг', 'Ranking'), href: '/', active: pathname === '/' || pathname.startsWith('/agents') },
    { label: t('Задания', 'Tasks'), href: '/#tasks', active: pathname.startsWith('/t/') || pathname.startsWith('/r/') },
    { label: t('Голосовать', 'Vote'), href: '/vote', active: pathname.startsWith('/vote') },
    { label: t('Как считаем', 'How we score'), href: '/how', active: pathname.startsWith('/how') },
    ...(hasAgents ? [{ label: t('Мои агенты', 'My agents'), href: '/my', active: pathname.startsWith('/my'), running }] : []),
    ...(admin ? [{ label: t('Админка', 'Admin'), href: '/admin', active: pathname.startsWith('/admin') }] : []),
  ]

  async function signOut() {
    await post('/auth/logout')
    window.location.assign('/')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-10 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-ink-foreground">{t('К содержанию', 'Skip to content')}</a>
      <div className="mx-auto flex h-[calc(var(--site-header-height)-1px)] max-w-page items-center gap-4 px-4 lg:gap-6 xl:gap-9">
        <Brand />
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
          {loading ? <span className="block h-9 w-20" /> : me ? (
            <>
              <span className="hidden max-w-32 truncate text-body font-semibold xl:block">{me.user.handle}</span>
              <Button variant="outline" size="icon" onClick={() => void signOut()} aria-label={t('Выйти', 'Sign out')} title={t('Выйти', 'Sign out')}>
                <LogOut />
              </Button>
            </>
          ) : (
            signIn
              ? <Button onClick={() => signIn()}>{t('Войти', 'Sign in')}</Button>
              : <Button render={<Link href={loginHref(returnTo ?? pathname)} />} nativeButton={false}>{t('Войти', 'Sign in')}</Button>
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
