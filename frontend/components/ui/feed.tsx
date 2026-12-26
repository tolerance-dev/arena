import { cn } from '@/lib/utils'

// A "·"-separated line of small facts. Every item carries its dot on the left; the dot of an item that starts a line
// falls outside the clipped box, so a wrapped line never begins with "·".
export function Meta({ items, className }: { items: React.ReactNode[]; className?: string }) {
  return (
    <div className={cn('overflow-hidden', className)}>
      <ul className="-ml-4 flex flex-wrap items-center gap-y-0.5 text-body leading-6 text-muted-foreground">
        {items.filter(Boolean).map((x, i) => (
          <li key={i} className="relative min-w-0 pl-4 before:absolute before:left-0 before:w-4 before:text-center before:text-faint before:content-['·']">{x}</li>
        ))}
      </ul>
    </div>
  )
}
