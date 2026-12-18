'use client'

import type { KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'

export function PillTabs<T extends string>({ id, label, value, options, onChange, className }: {
  id: string
  label: string
  value: T
  options: { value: T; label: React.ReactNode; count?: number }[]
  onChange: (v: T) => void
  className?: string
}) {
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = index === 0 ? last : index - 1; break
      case 'ArrowRight': next = index === last ? 0 : index + 1; break
      case 'Home': next = 0; break
      case 'End': next = last; break
      default: return
    }
    event.preventDefault()
    const tab = options[next].value
    onChange(tab)
    document.getElementById(`${id}-${tab}`)?.focus()
  }

  return (
    <div role="tablist" aria-label={label} className={cn('grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1 sm:flex sm:flex-wrap', className)}>
      {options.map((option, index) => {
        const active = option.value === value
        return (
          <button key={option.value} id={`${id}-${option.value}`} type="button" role="tab" aria-selected={active}
            aria-controls={`${id}-panel`} tabIndex={active ? 0 : -1} onClick={() => onChange(option.value)} onKeyDown={(event) => move(event, index)}
            className={cn('flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-body font-semibold transition-colors sm:px-4',
              active ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:bg-card hover:text-foreground')}>
            {option.label}
            {option.count != null && <span className={cn('rounded-full px-1.5 text-meta tnum', active ? 'bg-accent text-accent-foreground' : 'bg-secondary text-muted-foreground')}>{option.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
