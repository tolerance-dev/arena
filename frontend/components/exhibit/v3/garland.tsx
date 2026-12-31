import { cn } from '@/lib/utils'

// A string of lights along the top of a wall: the wire sags between hooks and four bulbs hang from each sag, taking
// turns to dim. Each sag is 200 wide; there are enough of them for a very wide screen.
const BULBS = ['fill-ny-frost', 'fill-ny-wine', 'fill-ny-paper', 'fill-ny-spruce']
// Where the wire is at each bulb: y = 2 + 84·t·(1 − t) for x = 200·t.
const HOOKS = [[25, 11.2], [75, 21.7], [125, 21.7], [175, 11.2]]

export function Garland({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none flex overflow-hidden', className)}>
      {Array.from({ length: 14 }, (_, sag) => (
        <svg key={sag} viewBox="0 0 200 56" className="h-[42px] w-[150px] shrink-0 sm:h-14 sm:w-[200px]">
          <path d="M0 2 Q100 44 200 2" fill="none" className="stroke-ny-ink" strokeWidth="2" />
          {HOOKS.map(([x, y], i) => (
            <g key={x}>
              <rect x={x - 3} y={y} width="6" height="7" className="fill-ny-ink" />
              <ellipse cx={x} cy={y + 17} rx="7.5" ry="10.5" className={cn('ny-bulb', BULBS[(sag + i) % BULBS.length])}
                style={{ '--i': (sag * 3 + i) % 4 } as React.CSSProperties} />
            </g>
          ))}
        </svg>
      ))}
    </div>
  )
}
