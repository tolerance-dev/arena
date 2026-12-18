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

  const nav = [
    { label: t('Топ', 'Top'), href: '/', active: pathname === '/' || ['/t/', '/r/', '/agents'].some((x) => pathname.startsWith(x)) },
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
    <header className="sticky top-0 z-20 border-b border-border bg-background">
      <div className="mx-auto flex h-[58px] max-w-page items-center gap-6 px-4 md:h-[72px] md:gap-10">
        <Brand />
        <nav className="hidden items-center gap-7 md:flex">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}
              className={cn('text-title font-semibold transition-colors duration-150 hover:text-primary',
                item.active ? 'text-foreground' : 'text-muted-foreground')}>
              {item.label}{!!item.running && <Running n={item.running} />}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <LocaleSwitch className="max-md:hidden" />
          {admin && !pathname.startsWith('/my') && (
            <Button className="max-sm:w-9 max-sm:px-0" aria-label={t('Загрузить агента', 'Upload agent')}
              render={<Link href="/my" />} nativeButton={false}>
              <Plus /><span className="max-sm:hidden">{t('Загрузить агента', 'Upload agent')}</span>
            </Button>
          )}
          {loading ? <span className="block h-9 w-20" /> : me ? (
            <>
              <span className="hidden max-w-[10rem] truncate text-body font-semibold sm:block">{me.user.handle}</span>
              <Button variant="outline" size="icon" onClick={() => void signOut()} aria-label={t('Выйти', 'Sign out')} title={t('Выйти', 'Sign out')}>
                <LogOut />
              </Button>
            </>
          ) : (
            signIn
              ? <Button onClick={() => signIn()}>{t('Войти', 'Sign in')}</Button>
              : <Button render={<Link href={loginHref(returnTo ?? pathname)} />} nativeButton={false}>{t('Войти', 'Sign in')}</Button>
          )}
          <Button variant="outline" size="icon" className="md:hidden" aria-label={t('Меню', 'Menu')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-border px-4 pt-2 pb-4 md:hidden">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}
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
