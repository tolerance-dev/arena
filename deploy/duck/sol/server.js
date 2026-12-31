import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'

const directory = process.env.DATA_DIR || 'data'
mkdirSync(directory, { recursive: true })
const db = new DatabaseSync(directory + '/post.sqlite')
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS letters (
    id INTEGER PRIMARY KEY,
    sender TEXT NOT NULL,
    body TEXT NOT NULL,
    normalized TEXT NOT NULL,
    recipient TEXT UNIQUE,
    UNIQUE(sender, normalized)
  );
  CREATE INDEX IF NOT EXISTS available ON letters(id) WHERE recipient IS NULL;
`)
const count = db.prepare('SELECT count(*) AS total FROM letters WHERE sender = ?')
const inbox = db.prepare('SELECT body FROM letters WHERE recipient = ?')
const add = db.prepare('INSERT OR IGNORE INTO letters(sender, body, normalized) VALUES (?, ?, ?)')
const assign = db.prepare(`
  UPDATE letters SET recipient = ?
  WHERE id = (
    SELECT id FROM letters WHERE recipient IS NULL AND sender <> ?
    ORDER BY id LIMIT 1
  ) RETURNING body
`)
const recipe = JSON.parse(readFileSync(new URL('./recipe.json', import.meta.url)))

function exchange(visitor, message) {
  db.exec('BEGIN IMMEDIATE')
  try {
    let { total } = count.get(visitor)
    if (message && total < 5) {
      const key = message.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
      if (!add.run(visitor, message, key).changes) {
        throw new Error('Такое послание уже отправлено. Напиши что-нибудь новое.')
      }
      total++
    }
    const state = { total }
    if (total >= 3) {
      const letter = inbox.get(visitor) || assign.get(visitor, visitor)
      state.wish = letter?.body || null
    }
    if (total >= 5) state.recipe = recipe
    db.exec('COMMIT')
    return state
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function api(req, res) {
  const cookie = req.headers.cookie?.match(/(?:^|; *)winterPost=([0-9a-f-]{36})(?:;|$)/)?.[1]
  if (req.method === 'GET') {
    if (cookie) return json(res, 200, exchange(cookie))
    res.setHeader('Set-Cookie', 'winterPost=' + randomUUID() + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000')
    return json(res, 200, { total: 0 })
  }
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') {
    return json(res, 400, { error: 'Неверный формат письма.' })
  }
  if (!cookie) return json(res, 403, { error: 'Разреши cookies и обнови страницу.' })
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 4096) return json(res, 413, { error: 'Письмо слишком длинное.' })
  }
  let message
  try {
    message = JSON.parse(raw)?.message
  } catch {}
  if (typeof message !== 'string' || message.length > 300 || !/\p{L}/u.test(message)) {
    return json(res, 400, { error: 'Напиши пожелание словами, до 300 символов.' })
  }
  try {
    return json(res, 200, exchange(cookie, message.trim()))
  } catch (error) {
    if (error.code) throw error
    return json(res, 409, { error: error.message })
  }
}

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain'
}
const server = createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0]
    if (path === '/api/post') return await api(req, res)
    const file = path === '/' ? '/index.html' : path
    const type = types[extname(file)]
    if (!type || !/^\/[\w.-]+$/.test(file)) return res.writeHead(404).end()
    const data = readFileSync(new URL('./public' + file, import.meta.url))
    res.writeHead(200, { 'Content-Type': type })
    res.end(data)
  } catch (error) {
    if (error.code === 'ENOENT') return res.writeHead(404).end()
    console.error(error)
    json(res, 500, { error: 'Почта временно недоступна. Попробуй ещё раз.' })
  }
})

server.listen(Number(process.env.PORT || 5173), '0.0.0.0', () => {
  console.log('Почта чудес • http://localhost:' + server.address().port)
})
