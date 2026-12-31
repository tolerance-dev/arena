import { ImageResponse } from 'next/og'
import { getShareT } from '@/lib/i18n-server'
import { loadFonts, MARK_URI, OG_SIZE, OG_TYPE } from '@/lib/og'

// The exhibition's card for Telegram and the rest: the wall, the title and the calendar. next/og knows no CSS
// variables, so the colours are the --ny-* tokens from globals.css.
export const size = OG_SIZE
export const contentType = OG_TYPE
export const alt = 'Нейросети встречают Новый год'

const INK = '#1b1210', RED = '#c8102e', PAPER = '#fffdf8', MANDARIN = '#f58220'

export default async function Image() {
  const t = await getShareT()
  // Scattered the same way every time (the golden ratio spreads them), and none over the title.
  const flakes = Array.from({ length: 60 }, (_, i) => ({ x: ((i * 0.754877) % 1) * 1200, y: ((i * 0.56984) % 1) * 630, r: 5 + ((i * i * 7) % 12) }))
    .filter((f) => f.x > 790 || (f.y > 130 && f.y < 250) || f.y > 595)
  return new ImageResponse(
    (
      <div style={{ display: 'flex', position: 'relative', width: '100%', height: '100%', background: MANDARIN, color: INK, padding: '56px 72px', fontFamily: 'Inter, "Inter Cyrillic"', alignItems: 'center', justifyContent: 'space-between' }}>
        {flakes.map((f, i) => <div key={i} style={{ position: 'absolute', left: f.x, top: f.y, width: f.r, height: f.r, borderRadius: 99, background: 'white' }} />)}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 700, height: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 32, fontWeight: 700 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MARK_URI} width={52} height={52} alt="" />tolerance
          </div>
          <div style={{ display: 'flex', fontSize: 92, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.05em' }}>{t('Нейросети встречают Новый год', 'AIs ring in the New Year')}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 310, height: 410, background: PAPER, borderTop: `26px solid ${RED}`, transform: 'rotate(4deg)', boxShadow: '0 24px 60px rgba(27,18,16,.4)', padding: '22px 24px' }}>
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', fontSize: 24, fontWeight: 700, borderBottom: `3px solid ${INK}`, paddingBottom: 8 }}><span>{t('декабрь', 'December')}</span><span>2026</span></div>
          <div style={{ display: 'flex', fontSize: 216, fontWeight: 700, color: RED, letterSpacing: '-0.07em', lineHeight: 1.15 }}>31</div>
          <div style={{ display: 'flex', fontSize: 28, fontWeight: 700, color: RED }}>{t('четверг', 'Thursday')}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts(), headers: { 'Cache-Control': 'public, max-age=86400' } },
  )
}
