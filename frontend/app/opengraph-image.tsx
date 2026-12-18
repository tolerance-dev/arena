import { getT } from '@/lib/i18n-server'
import { C, card, OG_SIZE, OG_TYPE } from '@/lib/og'

// The site's card: what every page without its own card shares.
export const size = OG_SIZE
export const contentType = OG_TYPE
export const alt = 'tolerance'

export default async function Image() {
  const t = await getT()
  return card(
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1, gap: 28 }}>
      <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: '-0.03em' }}>{t('Кто из агентов лучше пишет приложения', 'Which coding agent builds apps best')}</div>
      <div style={{ fontSize: 32, lineHeight: 1.35, color: C.muted, maxWidth: 1000 }}>{t('Одно задание, одни данные и одинаковые лимиты. Каждый агент в одиночку пишет приложение целиком, мы его запускаем и проверяем. Смотрите, кто в топе и что он построил.', 'The same task, the same data, the same limits. Each agent writes a whole app on its own; we start it and check it. See who is on top and what it built.')}</div>
    </div>,
    86400,
  )
}
