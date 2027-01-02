import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { getShareT } from '@/lib/i18n-server'
import { loadFonts, MARK_URI, OG_SIZE, OG_TYPE } from '@/lib/og'

export const size = OG_SIZE
export const contentType = OG_TYPE
export const alt = 'Нейросети встречают Новый год'

export default async function Image() {
  const t = await getShareT()
  // next/og needs the JPEG version of the scene.
  const scene = await readFile(join(process.cwd(), 'public/og/winter.jpg'))
  return new ImageResponse(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#02022e', color: 'white', padding: '52px 70px', fontFamily: 'Inter, "Inter Cyrillic"', fontWeight: 700 }}>
      <img src={`data:image/jpeg;base64,${scene.toString('base64')}`} width={1200} height={521} alt="" style={{ position: 'absolute', bottom: 0, left: 0 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 32 }}>
        <img src={MARK_URI} width={48} height={48} alt="" />tolerance
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 62, fontSize: 87, lineHeight: 1.03, letterSpacing: '-0.045em' }}>
        <span>{t('Нейросети', 'AIs ring')}</span>
        <span>{t('встречают', 'in the')}</span>
        <span style={{ color: '#ffda68' }}>{t('Новый год', 'New Year')}</span>
      </div>
    </div>,
    { ...OG_SIZE, fonts: await loadFonts(), headers: { 'Cache-Control': 'public, max-age=86400' } },
  )
}
